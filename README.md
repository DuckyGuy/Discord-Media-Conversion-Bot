# Discord Media Conversion Bot

A powerful Discord bot built with [Discord.js](https://discord.js.org/) that allows users to download and convert media files (e.g., videos and audio) from various platforms like YouTube and TikTok. The bot supports high-quality downloads, file uploads to external storage, and seamless interaction in both servers and private DMs.

---

## Features

- **Media Downloads**: Download videos and audio from supported platforms.
- **High-Quality Conversion**: Convert media to MP4 or MP3 with customizable quality options.
- **External File Hosting**: Automatically upload large files (>20MB) to a custom file hosting service.
- **DM Support**: Use the bot in private DMs or group chats.
- **Progress Feedback**: Real-time progress updates for downloads and uploads.
- **Duplicate Handling**: Avoid redundant uploads with SHA-256 deduplication.
- **Secure and Reliable**: Includes MIME validation, malware scanning hooks, and rate limiting.

---

## Project Structure

```
discord-media-conversion-bot
├── src
│   ├── index.js          # Entry point of the bot
│   ├── commands
│   │   ├── download.js   # Command to download media
│   │   └── convert.js    # Command to convert media
│   ├── events
│   │   └── ready.js      # Event listener for bot readiness
│   └── config
│       └── config.js     # Configuration settings (e.g., tokens, API keys)
├── package.json          # NPM configuration file
├── .env                  # Environment variables (ignored in Git)
└── README.md             # Project documentation
```

---

## Prerequisites

- **Node.js**: Version 16 or higher
- **Discord Account**: To add the bot to your server
- **FFmpeg**: Required for media conversion
- **External File Hosting API**: For large file uploads (optional)

---

## Installation

### 1. Clone the Repository

```bash
git clone <repository-url>
cd discord-media-conversion-bot
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Set Up Environment Variables

Create a `.env` file in the project root and add the following:

```env
BOT_TOKEN=your_discord_bot_token
CLIENT_ID=your_discord_client_id
GUILD_ID=your_test_guild_id
UPLOAD_BASE_URL=https://your-upload-api.com
UPLOAD_API_TOKEN=your_upload_api_token
UPLOAD_DISCORD_LIMIT_MB=20
```

### 4. Configure FFmpeg

Ensure FFmpeg is installed on your system. On Ubuntu, you can install it with:

```bash
sudo apt update
sudo apt install ffmpeg
```

---

## Running the Bot

Start the bot with:

```bash
npm start
```

You should see a message in the console indicating that the bot is online.

---

## Usage

### Commands

| Command       | Description                                      | Example Usage                  |
|---------------|--------------------------------------------------|--------------------------------|
| `/download`   | Download a video or audio from a URL.            | `/download url:<url> format:mp4-best` |
| `/convert`    | Convert a media file to MP4 or MP3.              | `/convert file:<file> format:mp3` |

### File Hosting

- Files larger than 20MB are automatically uploaded to the configured external file hosting service.
- The bot will return a public URL for the uploaded file.

---

## Troubleshooting

### Common Issues

#### 1. **Invalid Token Error**
   - Ensure `BOT_TOKEN` in `.env` is correct.
   - Regenerate the token in the [Discord Developer Portal](https://discord.com/developers/applications) if necessary.

#### 2. **FFmpeg Not Found**
   - Verify FFmpeg is installed and accessible in your system's PATH.
   - Run `ffmpeg -version` to confirm installation.

#### 3. **Commands Not Appearing**
   - Ensure commands are registered globally by running `node src/init.js`.
   - Wait up to 1 hour for global commands to propagate.

#### 4. **File Upload Fails**
   - Check `UPLOAD_BASE_URL` and `UPLOAD_API_TOKEN` in `.env`.
   - Ensure the external file hosting service is reachable.

---

## License

This project is licensed under the [MIT License](LICENSE).

---

## Links

- [Discord Developer Portal](https://discord.com/developers/applications)
- [Discord.js Documentation](https://discord.js.org/#/docs)
- [FFmpeg Documentation](https://ffmpeg.org/documentation.html)