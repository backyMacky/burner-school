<p align="center"><img src="docs/assets/logo.svg" alt="Burner School logo: a spray can with a fan of four colours" width="96"></p>

<h1 align="center">Burner School</h1>

<p align="center">
<img src="docs/readme-assets/price.svg" alt="Price: free" width="94">
<img src="docs/readme-assets/headset.svg" alt="Headset: Oculus Go" width="148">
<img src="docs/readme-assets/version.svg" alt="Newest version" width="114">
<img src="docs/readme-assets/internet.svg" alt="Works offline" width="112">
<img src="docs/readme-assets/licence.svg" alt="Site and installers: MIT licence" width="170">
</p>

<p align="center"><b>Learn graffiti by tracing it, on your Oculus Go.</b><br>Start with bubble letters. End with your own burner.</p>

<p align="center"><a href="https://github.com/backyMacky/burner-school/releases/latest/download/BurnerSchool-Go.apk"><img src="docs/assets/download.svg" alt="Download the APK for Oculus Go" width="420"></a></p>

<p align="center">
<a href="https://backymacky.github.io/burner-school/install.html"><b>Install guide</b></a> ·
<a href="#controls">Controls</a> ·
<a href="#what-is-in-it">What is in it</a> ·
<a href="#tested-and-not-tested">Tested</a> ·
<a href="https://github.com/backyMacky/burner-school/releases/latest">All downloads</a> ·
<a href="https://backymacky.github.io/burner-school/">Website</a>
</p>

<p align="center"><img src="site/img/app-painted.jpg" alt="The word START painted in coral, teal and yellow on a brick wall, with a spray can in front" width="880"><br><sub>A real picture from the app, taken on an Android emulator.</sub></p>

You stand in front of a wall with the word START in outline, and you fill it in. Five lessons later
you paint a full burner: a big, finished, full-colour piece. Then you switch the outline off and paint your own.

## Install

<p align="center"><img src="docs/assets/flow.svg" alt="Five steps: developer mode, USB driver, plug in, press Install, paint" width="880"></p>

**You need** an Oculus Go, a computer, and a micro-USB cable that carries data.

1. **Turn on developer mode** in Meta's phone app. Once.
2. **Windows only:** add [Meta's USB driver](https://developers.meta.com/horizon/downloads/package/oculus-adb-drivers/). Once.
3. **Plug the headset into your computer.**
4. **Open the [install page](https://backymacky.github.io/burner-school/install.html) in Chrome or Edge and press Install.** Put the headset on and allow USB debugging.
5. **On the headset,** open Library, then Unknown Sources, then Burner School.

Stuck? Meta's app often gets stuck with a Go. The [full guide](https://backymacky.github.io/burner-school/install.html) lists what to try.

<details><summary><b>Other ways to install</b></summary>

| You have | Download | Then |
|---|---|---|
| Windows | [BurnerSchool-Go-Windows.zip](https://github.com/backyMacky/burner-school/releases/latest/download/BurnerSchool-Go-Windows.zip) | Unzip it and double-click **Install Burner School** |
| Mac or Linux | [BurnerSchool-Go-Mac-Linux.zip](https://github.com/backyMacky/burner-school/releases/latest/download/BurnerSchool-Go-Mac-Linux.zip) | Unzip it and run `sh install.sh` in that folder |
| SideQuest or adb | [BurnerSchool-Go.apk](https://github.com/backyMacky/burner-school/releases/latest/download/BurnerSchool-Go.apk) | `adb install -r BurnerSchool-Go.apk` |

</details>

## Controls

<p align="center"><img src="docs/assets/controls.svg" alt="The Oculus Go controller with what each button does; the same list is in the table below" width="880"></p>

<details><summary><b>The same as a list</b></summary>

| Do this | And this happens |
|---|---|
| Hold the trigger | Spray |
| Swipe up or down | Can closer or further away |
| Swipe left or right | Move along the wall |
| Press the pad left or right | Previous or next colour |
| Press the pad in the middle | Quick menu |
| Back button | Undo; hold it to leave |
| Shake the controller | Bring the pressure back |

</details>

## What is in it

<p align="center"><img src="docs/assets/features.svg" alt="Five lessons, 629 colours and 15 caps, paint that drips, 300 stencils, 34 trains and 30 walls, works offline" width="880"></p>

Also: 90 more pieces to trace, undo, timelapse replay, photo cards, a boombox, and your own drawings as outlines.

| Lesson 1 | Lesson 2 | Lesson 3 | Lesson 4 | Lesson 5 |
|---|---|---|---|---|
| <img src="site/img/lesson-1.jpg" alt="START in bubble letters" width="160"> | <img src="site/img/lesson-2.jpg" alt="BOLD in block letters" width="160"> | <img src="site/img/lesson-3.jpg" alt="FLOW in leaning letters" width="160"> | <img src="site/img/lesson-4.jpg" alt="STYLE in wildstyle" width="160"> | <img src="site/img/lesson-5.jpg" alt="BURNER as a full piece" width="160"> |

**Only for the Oculus Go.** It does not run on a Quest. A Quest version is in the works.

## How installing works

<p align="center"><img src="docs/assets/architecture.svg" alt="The app goes from GitHub to your browser, which checks it and copies it over USB to the headset" width="880"></p>

The Install button is plain code you can read: [adb.js](https://github.com/backyMacky/burner-school/blob/main/site/adb.js) talks to the headset, [install.js](https://github.com/backyMacky/burner-school/blob/main/site/install.js)
explains what is happening. It uses no library and sends us nothing.

## Tested, and not tested

| What | Result, 24 December 2026 |
|---|---|
| Install button code, Windows installer, shell installer | Each installed the app on an Android 7.1 emulator, the Go's Android version |
| Install button against a simulated headset | 14 checks passed, such as a pulled cable, a full headset and a wrong device |
| The app on a real Oculus Go | Installed in 9 seconds with the code of the Install button, sent through adb. Runs at 72 frames per second |
| Starting it on a real Oculus Go | 102 cold starts in a row without a problem. Version 0.9.0 stayed black in 2 of 34, so please update |
| Pressing Install in Chrome with a real Oculus Go | Finds and opens the headset. It then stopped, as it should, because adb was using the headset. **A complete run is still to do.** [Tell us how it went](https://github.com/backyMacky/burner-school/issues/new/choose) |
| Shell installer on a real Mac or Linux computer | **Not tested yet** |

## Safe to install?

- It adds one app and changes nothing else. You can remove it like any other app.
- Every release has checksums in `SHA256SUMS.txt`. The Install button checks the file before it copies it.
- USB debugging lets a computer control the headset. Choose "Always allow" only on your own computer.
- Found a security problem? Use [private reporting](https://github.com/backyMacky/burner-school/security/advisories/new), not a public issue.

## Help, or show your work

Something is wrong: [open an issue](https://github.com/backyMacky/burner-school/issues/new/choose) and say what you did just before.
A question, or a piece to show: use the [discussions](https://github.com/backyMacky/burner-school/discussions).

Like it? Give it a star, so other Go owners find it.

<p align="center"><a href="https://buymeacoffee.com/bloombrine"><img src="docs/assets/coffee.svg" alt="Buy me a coffee" width="420"></a></p>

## What is in this repository

| Folder | What it is |
|---|---|
| [`site/`](https://github.com/backyMacky/burner-school/tree/main/site) | The website and the Install button |
| [`installers/`](https://github.com/backyMacky/burner-school/tree/main/installers) | The Windows, Mac and Linux installers |
| [`docs/`](docs) | The pictures on this page |
| [LICENSE.md](LICENSE.md) | Website and installers: MIT. The app: free to use and pass on unchanged; its source is not in here |

Paint in here as much as you like. Outside, only where you have permission.

<sub>Oculus Go, Quest and Meta are names of Meta. This project is not connected to Meta, or to any
transport company. The drawings, the lesson outlines and many of the walls were made with AI tools.</sub>
