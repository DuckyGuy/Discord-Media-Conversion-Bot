require('dotenv').config();

const config = {
    token: process.env.BOT_TOKEN,
    client_id: process.env.CLIENT_ID,
    guild_id: process.env.GUILD_ID,
    upload_base_url: process.env.UPLOAD_BASE_URL,
    upload_api_token: process.env.UPLOAD_API_TOKEN,
    upload_max_discord_mb: parseInt(process.env.UPLOAD_DISCORD_LIMIT_MB || '20', 10)
};

module.exports = config;