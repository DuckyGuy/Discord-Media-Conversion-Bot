const { SlashCommandBuilder } = require('discord.js');
const { ApplicationIntegrationType, InteractionContextType } = require('discord.js');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const FormData = require('form-data');
const { upload_base_url, upload_api_token, upload_max_discord_mb } = require('../config/config');

const TEMP_DIR = '/tmp';
const COOKIES_PATH = path.join(__dirname, '..', '..', 'cookies.txt');

function createProgressBar(percent, length = 20) {
    const filled = Math.round(length * percent / 100);
    const empty = length - filled;
    return '█'.repeat(filled) + '░'.repeat(empty);
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('download')
        .setDescription('Download a video or audio from a URL (YouTube, TikTok, etc.)')
        .addStringOption(option =>
            option.setName('url')
                .setDescription('The URL of the video')
                .setRequired(true))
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
                .setDescription('Output format')
                .setRequired(true)
                .addChoices(
                    { name: 'MP4 Video (Best Quality)', value: 'mp4-best' },
                    { name: 'MP4 Video (720p)', value: 'mp4-720' },
                    { name: 'MP4 Video (480p)', value: 'mp4-480' },
                    { name: 'MP3 Audio (Best Quality)', value: 'mp3-best' },
                    { name: 'MP3 Audio (128kbps)', value: 'mp3-128' }
                )),
    async execute(interaction) {
        const url = interaction.options.getString('url');
        const formatOption = interaction.options.getString('format');
        
        console.log(`[DOWNLOAD] Starting download request - URL: ${url}, Format: ${formatOption}, User: ${interaction.user.tag}, Timestamp: ${new Date().toISOString()}`);
        
        await interaction.deferReply();

        try {
            console.log(`[DOWNLOAD] Processing URL with yt-dlp: ${url}`);

            const [format, quality] = formatOption.split('-');
            const fileName = `media_${Date.now()}.${format}`;
            const filePath = path.join(TEMP_DIR, fileName);

            let ytdlpFormat;
            if (format === 'mp4') {
                switch (quality) {
                    case 'best':
                        ytdlpFormat = 'bv*+ba/best';
                        break;
                    case '720':
                        ytdlpFormat = 'bestvideo[ext=mp4][height<=720]+bestaudio[ext=m4a]/best[ext=mp4][height<=720]/best[height<=720]';
                        break;
                    case '480':
                        ytdlpFormat = 'bestvideo[ext=mp4][height<=480]+bestaudio[ext=m4a]/best[ext=mp4][height<=480]/best[height<=480]';
                        break;
                    default:
                        ytdlpFormat = 'bv*+ba/best';
                        break;
                }
            } else if (format === 'mp3') {
                switch (quality) {
                    case 'best':
                        ytdlpFormat = 'bestaudio/best';
                        break;
                    case '128':
                        ytdlpFormat = 'bestaudio[abr<=128]/bestaudio/best';
                        break;
                    default:
                        ytdlpFormat = 'bestaudio/best';
                        break;
                }
            }

            console.log(`[DOWNLOAD] Using yt-dlp format: ${ytdlpFormat}`);
            console.log(`[DOWNLOAD] Output file path: ${filePath}`);
            console.log(`[DOWNLOAD] Cookies path: ${COOKIES_PATH}`);

            await interaction.editReply('🚀 **Starting download...**\n📊 Initializing...');
            
            await new Promise((resolve, reject) => {
                const args = [
                    '-f', ytdlpFormat,
                    '-S', 'res,br',
                    '--newline',
                    '--progress',
                    '--extractor-args', 'youtube:player_client=android,web',
                ];

                if (format === 'mp4' && quality === 'best') {
                    args.push('--recode-video', 'mp4');
                } else if (format === 'mp4') {
                    args.push('--merge-output-format', 'mp4');
                } else {
                    args.push('--merge-output-format', format);
                }

                args.push('-o', filePath, url);

                if (format === 'mp3') {
                    args.push('--extract-audio', '--audio-format', 'mp3');
                    if (quality === '128') {
                        args.push('--audio-quality', '128K');
                    } else {
                        args.push('--audio-quality', '0');
                    }
                }

                if (fs.existsSync(COOKIES_PATH)) {
                    args.push('--cookies', COOKIES_PATH);
                    console.log(`[DOWNLOAD] Using cookies file: ${COOKIES_PATH}`);
                } else {
                    console.log(`[DOWNLOAD] No cookies file found, proceeding without cookies`);
                }

                args.push(
                    '--user-agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                    '--referer', 'https://www.youtube.com/',
                    '--add-header', 'Accept-Language:en-US,en;q=0.9',
                    '--add-header', 'Accept:text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
                    '--extractor-retries', '5',
                    '--fragment-retries', '5',
                    '--retry-sleep', '2',
                    '--no-check-certificate',
                    '--prefer-free-formats',
                    '--embed-metadata',
                    '--add-metadata',
                    '--sleep-interval', '1',
                    '--max-sleep-interval', '3'
                );

                console.log(`[DOWNLOAD] Executing yt-dlp with args: ${JSON.stringify(args.filter(arg => !String(arg).includes(COOKIES_PATH)))}`);

                const startTime = Date.now();
                let lastUserUpdate = 0;
                let currentProgress = 0;
                let downloadStage = 'Fetching video info...';

                const ytdlp = spawn('yt-dlp', args);
                let stdout = '';
                let stderr = '';

                ytdlp.stdout.on('data', (data) => {
                    const output = data.toString();
                    stdout += output;

                    const lines = output.split('\n');
                    for (const line of lines) {
                        if (/\[VideoConvertor\]|\[VideoRemuxer\]|\[Merger\]/i.test(line)) {
                            if (/\[VideoConvertor\]/i.test(line)) {
                                downloadStage = 'Re-encoding to MP4 (best quality)…';
                            } else if (/\[VideoRemuxer\]/i.test(line)) {
                                downloadStage = 'Remuxing to MP4…';
                            } else if (/\[Merger\]/i.test(line)) {
                                downloadStage = 'Merging video and audio…';
                                currentProgress = Math.max(currentProgress, 95);
                            }
                            console.log(`[DOWNLOAD] Stage: ${downloadStage}`);
                        }

                        if (line.includes('[download]')) {
                            const percentMatch = line.match(/(\d+\.?\d*)%/);
                            if (percentMatch) {
                                currentProgress = parseFloat(percentMatch[1]);
                                const progressBar = createProgressBar(currentProgress);
                                console.log(`[DOWNLOAD] Progress: ${progressBar} ${currentProgress.toFixed(1)}% - ${line.trim()}`);

                                const now = Date.now();
                                if (currentProgress % 10 < 1 || now - lastUserUpdate > 5000) {
                                    lastUserUpdate = now;
                                    downloadStage = 'Downloading…';
                                }
                            }
                        }
                    }
                });

                ytdlp.stderr.on('data', (data) => {
                    stderr += data.toString();
                    console.log(`[DOWNLOAD] yt-dlp stderr: ${data.toString().trim()}`);
                });

                const progressInterval = setInterval(async () => {
                    try {
                        const progressBar = createProgressBar(currentProgress, 15);
                        const qualityInfo = quality === 'best' ? 'Best Quality (no cap)' : quality.toUpperCase();

                        await interaction.editReply(
                            `🎥 **${format.toUpperCase()} Download Progress**\n` +
                            `🎯 Quality: ${qualityInfo}\n` +
                            `📊 ${progressBar} ${currentProgress.toFixed(1)}%\n` +
                            `⚡ ${downloadStage}`
                        );
                    } catch {}
                }, 3000);

                ytdlp.on('close', (code) => {
                    clearInterval(progressInterval);
                    const duration = Date.now() - startTime;
                    console.log(`[DOWNLOAD] yt-dlp process completed with code ${code} in ${duration}ms`);

                    if (code !== 0) {
                        console.error(`[DOWNLOAD] yt-dlp error for URL ${url}:`, {
                            exitCode: code,
                            stdout: stdout,
                            stderr: stderr,
                            fileName: fileName,
                            duration: duration,
                            timestamp: new Date().toISOString(),
                            cookiesUsed: fs.existsSync(COOKIES_PATH),
                            requestedQuality: quality
                        });
                        return reject(new Error(`yt-dlp failed: ${stderr || stdout || 'Unknown error'}`));
                    }
                    console.log(`[DOWNLOAD] yt-dlp completed successfully: ${fileName}`);
                    console.log(`[DOWNLOAD] Final progress: 100%`);
                    resolve();
                });

                ytdlp.on('error', (error) => {
                    clearInterval(progressInterval);
                    console.error(`[DOWNLOAD] yt-dlp process error:`, error);
                    reject(error);
                });

                setTimeout(() => {
                    clearInterval(progressInterval);
                    ytdlp.kill();
                    reject(new Error('Download timeout'));
                }, 600000);
            });

            if (!fs.existsSync(filePath)) {
                throw new Error(`Output file does not exist: ${filePath}`);
            }

            const fileStats = fs.statSync(filePath);
            if (fileStats.size === 0) {
                throw new Error(`Output file is empty: ${filePath}`);
            }

            console.log(`[DOWNLOAD] File ready for upload: ${filePath}`);
            const fileSizeMB = (fileStats.size / 1024 / 1024).toFixed(2);
            console.log(`[DOWNLOAD] File size: ${fileSizeMB} MB`);

            const thresholdMB = Number.isFinite(upload_max_discord_mb) ? upload_max_discord_mb : 20;
            if (fileStats.size > thresholdMB * 1024 * 1024) {
                console.log(`[UPLOAD] File exceeds threshold ${thresholdMB} MB; using external upload API.`);
                if (!upload_base_url || !upload_api_token) {
                    console.warn('[UPLOAD] Missing UPLOAD_BASE_URL or UPLOAD_API_TOKEN. Cannot upload externally.');
                    await interaction.editReply(`📁 File is ${fileSizeMB} MB which exceeds the ${thresholdMB} MB inline limit, and the upload service is not configured. Ask the admin to set UPLOAD_BASE_URL and UPLOAD_API_TOKEN.`);
                    fs.unlink(filePath, () => {});
                    return;
                }

                await interaction.editReply(`☁️ Download complete (${fileSizeMB} MB). Uploading to file host…`);

                const endpoint = new URL('/api/upload', upload_base_url).toString();
                const stream = fs.createReadStream(filePath);
                const form = new FormData();
                form.append('file', stream, fileName);

                let uploadedBytes = 0;
                const totalBytes = fileStats.size;
                let lastProgressEdit = 0;
                stream.on('data', (chunk) => {
                    uploadedBytes += chunk.length;
                    const percent = Math.min(100, (uploadedBytes / totalBytes) * 100);
                    const now = Date.now();
                    if (now - lastProgressEdit > 3000) {
                        lastProgressEdit = now;
                        const bar = createProgressBar(percent, 15);
                        interaction.editReply(`☁️ Uploading to host…\n${bar} ${percent.toFixed(1)}%`)
                            .catch(() => {});
                    }
                });

                try {
                    const headers = {
                        ...form.getHeaders(),
                        Authorization: `Bearer ${upload_api_token}`
                    };
                    console.log(`[UPLOAD] POST ${endpoint}`);

                    const resp = await axios.post(endpoint, form, {
                        headers,
                        maxBodyLength: Infinity,
                        maxContentLength: Infinity,
                        timeout: 600000
                    });

                    const status = resp.status;
                    const data = resp.data || {};
                    console.log(`[UPLOAD] Completed with status ${status}. Response:`, data);

                    if (data && data.url) {
                        const dedupedNote = data.deduped ? ' (deduplicated)' : '';
                        await interaction.editReply(`✅ Upload complete${dedupedNote}!\n🔗 ${data.url}`);
                    } else {
                        await interaction.editReply('✅ Upload complete. No URL returned by server.');
                    }
                } catch (uploadErr) {
                    console.error('[UPLOAD] Failed to upload file:', {
                        message: uploadErr.message,
                        status: uploadErr.response?.status,
                        data: uploadErr.response?.data,
                    });
                    const apiMsg = uploadErr.response?.data?.error ? ` Server: ${uploadErr.response.data.error}` : '';
                    await interaction.editReply(`❌ Failed to upload to file host.${apiMsg}`);
                } finally {
                    fs.unlink(filePath, (unlinkError) => {
                        if (unlinkError) {
                            console.error(`[UPLOAD] Failed to cleanup file ${filePath}:`, unlinkError.message);
                        } else {
                            console.log(`[UPLOAD] Cleaned up temporary file: ${filePath}`);
                        }
                    });
                }
                return;
            }

            const qualityInfo = quality === 'best' ? 'Best Quality' : quality.toUpperCase();
            const formatInfo = format.toUpperCase();
            await interaction.editReply({
                content: `✅ **${formatInfo} Download Complete!**\n🎯 Quality: ${qualityInfo}\n📊 Size: ${fileSizeMB} MB\n📎 File attached below:`,
                files: [filePath]
            });
            console.log(`[DOWNLOAD] File sent successfully to user: ${interaction.user.tag} (${fileSizeMB} MB, ${formatOption})`);

            setTimeout(() => {
                fs.unlink(filePath, (unlinkError) => {
                    if (unlinkError) {
                        console.error(`[DOWNLOAD] Failed to cleanup file ${filePath}:`, {
                            error: unlinkError.message,
                            code: unlinkError.code,
                            timestamp: new Date().toISOString()
                        });
                    } else {
                        console.log(`[DOWNLOAD] Cleaned up temporary file: ${filePath}`);
                    }
                });
            }, 5000);

        } catch (err) {
            console.error(`[DOWNLOAD] Command failed for user ${interaction.user.tag}:`, {
                url: url,
                format: formatOption,
                error: err.message,
                stack: err.stack,
                timestamp: new Date().toISOString(),
                workingDirectory: process.cwd(),
                tempDirectory: TEMP_DIR,
                cookiesAvailable: fs.existsSync(COOKIES_PATH)
            });

            let errorMessage = '❌ Failed to download the media.';
            
            if (err.message.includes('Sign in to confirm you\'re not a bot')) {
                if (!fs.existsSync(COOKIES_PATH)) {
                    errorMessage = '🔒 YouTube is blocking this request. Authentication required - please contact the bot administrator.';
                } else {
                    errorMessage = '🔒 YouTube authentication failed. The cookies may be expired - please contact the bot administrator.';
                }
            } else if (err.message.includes('Video unavailable')) {
                errorMessage = '🚫 This video is unavailable or private. Please check the URL and try again.';
            } else if (err.message.includes('No video formats found')) {
                errorMessage = '📹 No compatible video formats found for this URL. Try a different quality option.';
            } else if (err.message.includes('timeout')) {
                errorMessage = '⏱️ Download timed out. The video may be too long or the server is slow. Try again later.';
            } else {
                errorMessage += ' Please check if the URL is valid and accessible.';
            }
            
            await interaction.editReply(errorMessage);
        }
    },
};