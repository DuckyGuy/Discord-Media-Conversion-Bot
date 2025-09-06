const { SlashCommandBuilder, ApplicationIntegrationType, InteractionContextType } = require('discord.js');
const ffmpeg = require('fluent-ffmpeg');
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const FormData = require('form-data');
const { upload_base_url, upload_api_token, upload_max_discord_mb } = require('../config/config');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('convert')
        .setDescription('Convert an uploaded media file to a specified format.')
    .setDMPermission(true)
        .setIntegrationTypes([
            ApplicationIntegrationType.GuildInstall,
            ApplicationIntegrationType.UserInstall,
        ])
        .setContexts([
            InteractionContextType.Guild,
            InteractionContextType.BotDM,
            InteractionContextType.PrivateChannel,
        ])
        .addStringOption(option =>
            option.setName('format')
                .setDescription('The format to convert to (e.g., mp3, mp4, wav)')
                .setRequired(true)
        ),
    async execute(interaction) {
        await interaction.deferReply();
        const format = interaction.options.getString('format');
        const attachment = interaction.options.getAttachment('file') || (interaction.options._hoistedOptions.find(opt => opt.attachment) || {}).attachment;

        if (!attachment) {
            await interaction.reply({ content: 'Please upload a file to convert.', ephemeral: true });
            return;
        }

        const inputUrl = attachment.url;
        const inputFilename = path.join('/tmp', `input_${Date.now()}_${attachment.name}`);
        const outputFilename = path.join('/tmp', `output_${Date.now()}.${format}`);

    try {
            const response = await axios.get(inputUrl, { responseType: 'stream' });
            const writer = fs.createWriteStream(inputFilename);
            response.data.pipe(writer);

            await new Promise((resolve, reject) => {
                writer.on('finish', resolve);
                writer.on('error', reject);
            });

            await new Promise((resolve, reject) => {
                ffmpeg(inputFilename)
                    .toFormat(format)
                    .on('end', resolve)
                    .on('error', reject)
                    .save(outputFilename);
            });

            const stats = fs.statSync(outputFilename);
            const sizeMB = (stats.size / 1024 / 1024).toFixed(2);
            const thresholdMB = Number.isFinite(upload_max_discord_mb) ? upload_max_discord_mb : 20;

            if (stats.size > thresholdMB * 1024 * 1024) {
                const ext = `.${format.toLowerCase()}`;
                const canHost = ext === '.mp4' || ext === '.mp3';
                if (!canHost) {
                    await interaction.editReply(`Converted file is ${sizeMB} MB which exceeds ${thresholdMB} MB. The external host only accepts MP4/MP3.`);
                    return;
                }
                if (!upload_base_url || !upload_api_token) {
                    await interaction.editReply(`Converted file is ${sizeMB} MB which exceeds ${thresholdMB} MB, but upload service is not configured. Ask the admin to set UPLOAD_BASE_URL and UPLOAD_API_TOKEN.`);
                    return;
                }

                await interaction.editReply(`☁️ Converted (${sizeMB} MB). Uploading to file host…`);

                const endpoint = new URL('/api/upload', upload_base_url).toString();
                const form = new FormData();
                form.append('file', fs.createReadStream(outputFilename), path.basename(outputFilename));

                try {
                    const resp = await axios.post(endpoint, form, {
                        headers: {
                            ...form.getHeaders(),
                            Authorization: `Bearer ${upload_api_token}`
                        },
                        maxBodyLength: Infinity,
                        maxContentLength: Infinity,
                        timeout: 600000
                    });
                    const data = resp.data || {};
                    if (data.url) {
                        await interaction.editReply(`✅ Upload complete!\n🔗 ${data.url}`);
                    } else {
                        await interaction.editReply('✅ Upload complete. No URL returned by server.');
                    }
                } catch (e) {
                    const apiMsg = e.response?.data?.error ? ` Server: ${e.response.data.error}` : '';
                    await interaction.editReply(`❌ Failed to upload to file host.${apiMsg}`);
                }
                return;
            }

            await interaction.editReply({ files: [outputFilename], content: `Here is your converted file (${format})! (${sizeMB} MB)` });

        } catch (error) {
            console.error(error);
            if (interaction.deferred || interaction.replied) {
                await interaction.editReply({ content: 'There was an error converting your file.' });
            } else {
                await interaction.reply({ content: 'There was an error converting your file.', ephemeral: true });
            }
        } finally {
            fs.unlink(inputFilename, () => {});
            fs.unlink(outputFilename, () => {});
        }
    },
};