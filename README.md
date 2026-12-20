# udemy-downloader-gui

An independent desktop edition of [Udeler](https://github.com/heliomarpm/udemy-downloader-gui) for personal and Udemy Business accounts. This release updates the embedded browser for organization sign-in. It runs as a desktop window on your machine.

## Run locally

Install Git and Node.js 24 LTS, then run these commands in a terminal.

```sh
git clone https://github.com/trntuan/udemy-downloader-gui.git
npm --prefix udemy-downloader-gui ci
npm --prefix udemy-downloader-gui start
```

The first launch may download Electron. No API key or environment file is needed.

## Organization sign-in

Enable **Udemy Business** and enter your organization name or paste its HTTPS home page, for example `https://team.udemy.com/organization/home/`. Choose **Get Credentials**, then **Continue with SSO** if offered. Your browser session stays separate.

The desktop window and IBM SkillsBuild sign-in page were tested on Apple Silicon. Sign-in completion, course access, downloads, Windows and Linux have not been verified for this edition.

## Privacy and permitted use

The application stores account data locally. Use a trusted device. Keep login details, session data and diagnostic logs out of public issues. This edition removes the upstream remote telemetry configuration and console logging of the access token.

Use only with permission from the content owner and your organization. Udemy may restrict third-party downloads or suspend accounts. Check [Udemy’s terms](https://www.udemy.com/terms/) before use. DRM-protected videos are unsupported. This project is independent of Udemy and IBM.

## Development

Run `npm test` in the project directory to check organization URL handling. Use `npm run dev` to start Electron with developer tools. This repository publishes source code. There are no signed installers for this edition.

## Credits

Based on [heliomarpm’s revision 8690ee9](https://github.com/heliomarpm/udemy-downloader-gui/tree/8690ee9f6ba4c4922e639c9fd1e8e76b85dfef5a) of [Faisal Umair’s original Udeler](https://github.com/FaisalUmair/udemy-downloader-gui). Distributed under the [MIT license](https://github.com/trntuan/udemy-downloader-gui/blob/main/LICENSE).
