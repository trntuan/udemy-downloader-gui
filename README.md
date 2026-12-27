<h1 align="center">
  <img src="app/assets/images/build/icon.png" alt="Udeler" width="128"><br>
  Udeler | Course Downloader
</h1>

<p align="center">
  <a href="https://github.com/trntuan/udemy-downloader-gui/blob/main/package.json"><img alt="Source version 1.15.1" src="https://img.shields.io/badge/source-v1.15.1-8b00e8?style=for-the-badge"></a>
  <a href="https://www.electronjs.org/"><img alt="Electron 45" src="https://img.shields.io/badge/Electron-45-236278?style=for-the-badge"></a>
  <a href="https://github.com/trntuan/udemy-downloader-gui/blob/main/LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-16805b?style=for-the-badge"></a>
</p>

<p align="center">
  A desktop app for personal and Udemy Business accounts.<br>
  This independent edition updates the embedded browser for organization sign-in.
</p>

<p align="center">
  <a href="#run-locally">Installation</a> ·
  <a href="#organization-sign-in">Business sign-in</a> ·
  <a href="#screen-guide">Screen guide</a> ·
  <a href="#privacy-and-permitted-use">Privacy</a>
</p>

<p align="center">
  <img src="docs/media/demo.gif" width="500" alt="Udeler walkthrough showing download preferences, video quality selection and progress in the course list">
</p>
<p align="center">
  <a href="https://raw.githubusercontent.com/trntuan/udemy-downloader-gui/main/docs/media/demo.mp4">Open the 27-second walkthrough as MP4</a>
</p>

The walkthrough and screenshots come from [the original Udeler guide](https://github.com/heliomarpm/udemy-downloader-gui/tree/8690ee9f6ba4c4922e639c9fd1e8e76b85dfef5a). They show an earlier interface. For the current sign-in flow, see [Organization sign-in](#organization-sign-in).

## Screen guide

| Course status | Transfers | Preferences |
| :---: | :---: | :---: |
| [![Course completion and protected content indicators](docs/media/course-status.png)](docs/media/course-status.png) | [![Transfer queue and progress bar](docs/media/transfers.png)](docs/media/transfers.png) | [![Language, folder and resume settings](docs/media/preferences.png)](docs/media/preferences.png) |
| Check completion and content restrictions. | Track active downloads. | Choose a folder and whether to resume transfers. |

## Run locally

Install Git and Node.js 24 LTS, then run these commands in a terminal.

```sh
git clone https://github.com/trntuan/udemy-downloader-gui.git
npm --prefix udemy-downloader-gui ci
npm --prefix udemy-downloader-gui start
```

The first launch may download Electron. No API key or environment file is needed.

## Organization sign-in

Enable **Udemy Business** and enter your organization name or paste its HTTPS home page, for example `https://team.udemy.com/organization/home/`. Choose **Get Credentials**, then **Continue with SSO** if offered. Keep the sign-in window open until Udemy returns to your organization and confirms your account. Electron keeps a separate browser profile per organization on this Mac. It checks the saved session with Udemy on startup. Logout clears the active profile. Session expiry and organizational policy can require another sign-in.

Organization sign-in, session restoration and direct transfers were tested on Apple Silicon. Windows and Linux remain unverified.

## Privacy and permitted use

The application stores account data locally. Use a trusted device. Keep login details, session data and diagnostic logs out of public issues. This edition removes the upstream remote telemetry configuration and console logging of the access token.

Use only with permission from the content owner and your organization. Udemy may restrict third-party downloads or suspend accounts. Check [Udemy’s terms](https://www.udemy.com/terms/) before use. DRM-protected videos are unsupported. This project is independent of Udemy and IBM.

## Development

Run `npm test` in the project directory to check organization URLs and sign-in behavior. Use `npm run dev` to start Electron with developer tools. This repository publishes source code. There are no signed installers for this edition.

## Credits

Based on [heliomarpm’s revision 8690ee9](https://github.com/heliomarpm/udemy-downloader-gui/tree/8690ee9f6ba4c4922e639c9fd1e8e76b85dfef5a) of [Faisal Umair’s original Udeler](https://github.com/FaisalUmair/udemy-downloader-gui). Distributed under the [MIT license](https://github.com/trntuan/udemy-downloader-gui/blob/main/LICENSE).

## Background queue on macOS

After installing dependencies with Node.js 24 and configuring rclone, run `npm run engine:install`, then `udemy doctor` and `udemy ui`. The per-user launch agent processes one queued job at a time and rechecks pending work after login. Use `udemy help` for commands. See the [Vietnamese queue guide](/Users/dev/workspace-mac/udemy/local/udemy-downloader-gui/docs/ENGINE-VI.md) for controls and recovery.

## Direct Google Drive uploads on macOS

See the [Vietnamese runbook](https://github.com/trntuan/udemy-downloader-gui/blob/main/docs/DRIVE-QUICKSTART-VI.md) for setup, recovery and verification.

Select the rclone connection with `GDRIVE_REMOTE` (default `udemypro`) and create the Udemy → Courses folders in private Drive storage. Open **Tải khóa học** in Finder and select **Tải cả khóa lên Drive** on a course card. Start immediately or choose a 5- or 15-minute countdown. Keep the app open while waiting. The progress view estimates the time left for each stage after two verified items. One Electron instance runs at a time.

The course selector accepts MP4 files from download and playback metadata and an optional VTT track. Batch mode reads the course name from `UDELER_COURSE_TITLE` and processes eligible videos sequentially. It reports unsupported lessons separately. Each transfer uses a temporary Drive object, verifies its size and MD5, then moves it to the final name. A retry checks the saved receipt before sending video bytes again. A partially uploaded lesson restarts from the beginning. No local video staging is used.
