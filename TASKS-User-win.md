# VSCode - User-wide defined Tasks (Windows)

![Project Maintenance][maintenance-shield]

[![License][license-shield]](LICENSE)

**NOTE**: This page describes creating tasks **common to all of your projects/workspaces**. If, instead, you wish to have your P2 compile and download tasks unique to each your projects then go to the [Project Tasks](README.md) page.

## Automating Build and Download to our P2 development boards

This document is being developed over time as we prove-out a working environment for Windows.

To date, we have installations, compilation and downloading from **Windows** (_this page_), [**MacOS**](TASKS-User-macOS.md), and [**RaspiOS**](TASKS-User-RPi.md) (the Raspberry Pi OS - a Debian derived distribution).

Also, to date, we have building and download for **flexprop**, **PNut-TS**, **PNut-Fusion** (**pnuts**, which builds both P1 and P2), **PNut-Term-TS**, and **PNut** (*PNut is windows or windows emulator only.*) with direct USB-attached boards.

## Table of Contents

On this Page:

- [VSCode development of P2 Projects](#vscode-development-of-p2-projects) - basic development life-cycle
- [P2 Code Development with FlexProp](#enabling-p2-code-development-with-flexprop) - setting up
- [P2 Code Development with PNut](#enabling-p2-code-development-with-pnut) - setting up
- [Being consistent in your machine configuration](#being-consistent-in-your-machine-configuration) - why we are doing things this way
- [Installation and Setup](#development-machine-setup-and-configuration) - preparing your machine for P2 development using tools from within vscode
  - [Installing FlexProp](#installing-flexprop-on-windows)
  - [Installing PNut-TS](#installing-pnut-ts-on-windows)
  - [Installing PNut-Fusion (pnuts)](#installing-pnut-fusion-pnuts-on-windows)
  - [Installing PNut-Term-TS](#installing-pnut-term-ts-on-windows)
  - [Installing PNut](#installing-pnut-on-windows)
- [Tasks in VScode](#tasks-in-vscode) - this provides more detail about vscode tasks and lists work that is still needing to be done
  - [Adding the P2 Tasks](#adding-the-p2-tasks)
  - [Adding our Custom Keybindings](#custom-keybindings)
  - [Adding our notion of Top-level file for tasks to use](#adding-our-notion-of-top-level-file-for-tasks-to-use)

Additional pages:

- [TOP Level README](README.md) - Back to the top page of this repo
- [Setup focused on macOS only](TASKS-User-macOS.md) - All **macOS** notes
- [Setup focused on RPi only](TASKS-User-RPi.md) - All **Raspberry Pi** notes
- [VSCode REF: Tasks](https://code.visualstudio.com/docs/editor/tasks) - Offsite: VSCode Documentation for reference

**NOTE:** _The "P2 Code Development..." sections below provide step-by-step setup instructions_

### Latest Updates

```text
Latest Updates:
20 Dec 2026
- Added PNut-Fusion (pnuts) installation section
18 Mar 2026
- Updated tasks file in support of Spin2 v2.9.0 and later
09 Nov 2025
- Added PNut-Term-TS installation section
17 May 2025
- Adjusted Tasks content
01 May 2025
- Adjusted PNut-TS installation section
31 Aug 2024
- Add PNut-TS notes and installation
12 Jun 2024
- Updated to reflect new Spin2 Extension built-in compile/download support
18 Jul 2023
- Adopting formal install locations
- Made FlexProp and PNut setup the same steps for each
10 Apr 2023
- Awakened this Windows-specific setup page
```

## VSCode development of P2 Projects

By choosing to adopt the Custom Tasks described in this document along with the keybindings your work flow is now quite sweet.

- Create a new project
- Add existing files you have already created or are using from P2 Obex.
- Create your new top-level file.
- Add `{project}/.vscode/settings.json` file to identify the top-level file for the build tasks.

Iterate until your project works as desired:

- Make changes to file(s)
- Compile the files to see if they compile cleanly (cmd-shift-B) on whichever file you are editing
- Once the files compile cleanly
- Download and test (ctrl-shift-D, F10) [if you use keybindings shown in examples on this page]
- Alternatively, download your project to FLASH and test (ctrl-shift-F, F11) [if you use keybindings shown in examples on this page]

## Enabling P2 Code Development with FlexProp

To complete your setup so you can use FlexProp on your Windows machine under VScode you'll need to:

One time:

- Install FlexProp for all users to use on your windows machine
- Add our tasks to the user tasks.json file (_works across all your P2 projects_)
- Remove any old compile/download keybindings you may have.
- Optionally add a couple of VSCode extensions if you wish to have the features I demonstrated
  - "[Error Lens](https://marketplace.visualstudio.com/items?itemName=usernamehw.errorlens)" which adds the compile errors messages to the associated line of code
  - "[Explorer Exclude](https://marketplace.visualstudio.com/items?itemName=PeterSchmalfeldt.explorer-exclude)" which allows you to hide file types (e.g., .p2asm, .binary) from the explorer panel

For each P2 Project:

- Install a settings.json file identifying the project top-level file
  - Make sure the name of your top-level file is correctly placed in this settings.json file

## Enabling P2 Code Development with PNut-TS

To complete your setup so you can use PNut-TS on your Windows machine under VScode you'll need to:

One time:

- Install PNut-TS for all users to use on your windows machine
- Add our tasks to the user tasks.json file (_works across all your P2 projects_)
- Remove any old compile/download keybindings you may have.
- Optionally add a couple of VSCode extensions if you wish to have the features I demonstrated
  - "[Error Lens](https://marketplace.visualstudio.com/items?itemName=usernamehw.errorlens)" which adds the compile errors messages to the associated line of code
  - "[Explorer Exclude](https://marketplace.visualstudio.com/items?itemName=PeterSchmalfeldt.explorer-exclude)" which allows you to hide file types (e.g., .p2asm, .binary) from the explorer panel

For each P2 Project:

- Install a settings.json file identifying the project top-level file
  - Make sure the name of your top-level file is correctly placed in this settings.json file

## Enabling P1 and P2 Code Development with PNut-Fusion (pnuts)

Additionally, you can use PNut-Fusion on your Windows machine under VScode. It builds P1 (`.spin`) and P2 (`.spin2`) files. To complete your setup you'll need to:

One time:

- Install PNut-Fusion for all users to use on your windows machine
- Add our tasks to the user tasks.json file (_works across all your P2 projects_)
- Remove any old compile/download keybindings you may have.

For each project:

- Install a settings.json file identifying the project top-level file
  - Make sure the name of your top-level file is correctly placed in this settings.json file

P2 files download with PNut-Term-TS, as with PNut-TS. P1 files download with FlexProp's **proploader**, so install FlexProp as well if you want to download P1 programs. Without it a P1 file still compiles under pnuts, but the extension shows no download control.

## Enabling P2 Code Download and Debugging with PNut-Term-TS

To complete your setup so you can use PNut-Term-TS on your Windows machine under VScode you'll need to:

One time:

- Install PNut-Term-TS for all users to use on your windows machine

*The spin2 extension for VSCode will automatically see and use PNut-Term-TS when you select the PNut-TS or pnuts compiler for a P2 file.*

## Enabling P2 Code Development with PNut

To complete your setup so you can use PNut on your Windows machine under VScode you'll need to install PNut and then:

One time:

- Install a tasks.json file (_works across all your P2 projects_)
- Remove any old compile/download keybindings you may have.
- Optionally add a couple of VSCode extensions if you wish to have the features I demonstrated
  - "[Error Lens](https://marketplace.visualstudio.com/items?itemName=usernamehw.errorlens)" which adds the compile errors messages to the associated line of code
  - "[Explorer Exclude](https://marketplace.visualstudio.com/items?itemName=PeterSchmalfeldt.explorer-exclude)" which allows you to hide file types (e.g., .p2asm, .binary) from the explorer panel

For each P2 Project:

- Install a settings.json file identifying the project top-level file
  - Make sure the name of your top-level file is correctly placed in this settings.json file

## Being consistent in your machine configuration

I have mostly macs for development but I also have a Windows machine and a number of Raspberry PIs (derived from Debian Linux Distribution (distro.)) and even some larger Ubuntu Machines (also derived from Debian Linux distro.). If you, like me, intend to be able to run VSCode on many of your development machines and you want to make your life easier then there are a couple of things we know already that can help you.

- **Synchronize your VSCode settings and extensions** automatically by installing and using the **Settings Sync** VScode extension. Any changes you make to one machine then will be sync'd to your other VScode machines.

- **Be very consistent in where you install tools** for each type of OS. (e.g., for all Windows machines make sure you install FlexProp, PNut-TS, PNut-Fusion, and PNut, in the same location on each Windows machine.) By being consistent your tasks will run no matter which machine you are running on.
  There is nothing worse than trying to remember where you installed a specific tool on the machine you are currently logged into. Because you install say FlexProp in the same place on all your Raspberry Pi's you will know where to find it no matter which RPi you are logged in to.

  - All like operating systems should have a specific tool installed in the same location on each. (e.g., all Windows machines have FlexProp installed in one location, all macOS machines have FlexProp installed in a different location that on Windows but it is the same location across all Macs, etc.)
  - During the first-time installation of a tool on a machine, finish the process by configuring the PATH to the tool so that terminals/consoles can access the tool by name. This allows VSCode to run the tool from its build tasks.json file without needing to know where the tool is installed! On Windows machines this is done by editing the User Environment PATH variable from within the Settings Application. On Mac's and Linux machines (RPi's) this is done by editing the shell configuration file (e.g., Bash you edit the ~/.bashrc file) and adjusting the `export PATH=...` line/lines.

## Development Machine Setup and Configuration

### Setup and Configure for P2 development

[**Optional**] if you want to remote into your windows machine from a another desktop running VSCode on your network then you want to install OpenSSH client and server by following: [Install OpenSSH](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_install_firstuse?tabs=gui).

### Installing FlexProp on Windows

On Windows machines we get the latest binaries by downloading a `flexprop-{version}.zip` file from the [FlexProp Releases Page](https://github.com/totalspectrum/flexprop/releases) and unpacking the zip file to produce a `FlexProp` folder containing the new version.

**NOTE**: _The FlexProp tool-set does not have a standard install location. So we will likely have many locations amongst all of us P2 users. You have to take note of where you installed it and then adjust the following examples to point to where your binaries ended up on your file system. Alternatively, it should be safe to just follow what I do in these instructions explicitly. This has the benefit that more of us will be able to help each other out with tools problems as more of us will be set up the same._

Next we move this new version into place.

#### Install FlexProp

Get the latest binaries by downloading a `flexprop-{version}.zip` file from the [FlexProp Releases Page](https://github.com/totalspectrum/flexprop/releases).

We are making a new program install location in these steps. We can't use `C:\Program Files (x86)` as FlexProp expects to be able to write to its own directory. So, Create a new program files directory called `C:\Programs\TotalSpectrum\FlexProp` and unpack the .zip file into that directory. Make sure that this directory is writable.

Finish up by adding `C:\Programs\TotalSpectrum\FlexProp` to PATH as described in [add a new PATH element](#os-windows).

#### Update FlexProp

Like we do on the other platforms here's the suggested update strategy:

- Download and zip the latest version from [FlexProp Releases Page](https://github.com/totalspectrum/flexprop/releases)
- Remove any `C:\Programs\TotalSpectrum\FlexProp-prior` (the prior version of FlexProp)
- Rename your existing `C:\Programs\TotalSpectrum\FlexProp` folder to `C:\Programs\TotalSpectrum\FlexProp-prior`
- Create a new empty directory `C:\Programs\TotalSpectrum\FlexProp` and make it writeable
- Unpack the latest downloaded .zip into the newly re-created `C:\Programs\TotalSpectrum\FlexProp` folder

**NOTE:** We use this move-aside technique for updating the FlexProp compiler. When a language compiler is updated more frequently it is not uncommon to one or twice a year experience a breaking change in how the new compiler handles your existing code. Assuming the version you are moving aside works well against all your projects, we move it aside and install the new version. Should you find that the new version doesn't work well against one of your projects you will still have the prior version so you can build the project with the older version that would fail with the new version. _You can always skip this move-aside step if you don't care about this issue._

### Installing PNut-TS on Windows

On Windows machines we get the latest binaries by downloading a `{os-arch}.zip` file from the [PNut-TS Releases](https://github.com/ironsheep/PNut-TS/releases) page under the [Assets] dropdown, and unpacking the zip file to produce a `pnut_ts` folder containing the new version.

**NOTE**: _The PNut-TS tool-set does not have a standard install location on Windows. So we will likely have many locations amongst all of us P2 users. You have to take note of where you installed it and then adjust the following examples to point to where your binaries ended up on your file system. Alternatively, it should be safe to just follow what I do in these instructions explicitly. This has the benefit that more of us will be able to help each other out with tools problems as more of us will be set up the same._

Next we move this new version into place.

#### Install PNut-TS

Architecture specific PNut-TS .zip files available for Windows:

| Archive Name | Operating System | Architecture | Unpack Leaves
| --- | --- | --- | --- |
| pnut-ts-win-arm64-{MMmmpp}.zip| Windows | Arm 64 bit | pnut_ts/
| pnut-ts-win-x64-{MMmmpp}.zip| Windows | Intel x86-64 bit | pnut_ts/

**NOTE:** *where -MMmmpp is the release version. (E.g., -014303.zip means v1.43.3.)*

Get the latest binaries by downloading a `pnut-ts-{os-arch}-{MMmmpp}.zip` file from the [PNut-TS Releases](https://github.com/ironsheep/PNut-TS/releases) page under the [Assets] dropdown.

We are making a new program install location in these steps. We are going to use the same root directory as FlexProp but we have a new vendor. So, Create a new program files directory called `C:\Programs\IronSheepProductions\` and unpack the .zip file into that directory. Depending upon which command you use to do this you may have created a folder named after the .zip file. If this happens then inside that folder is the pnut\_ts folder. Just move it out of the .zip-named folder into this folder. Then remove the now empty .zip-named folder.  In the end you should have a `C:\Programs\IronSheepProductions\pnut_ts\` folder with a pnut_ts.exe file within it along with other documentation.

Finish up by adding `C:\Programs\IronSheepProductions\pnut_ts` to PATH as described in [add a new PATH element](#os-windows).

#### Update PNut-TS

Like we do on the other platforms here's the suggested update strategy:

- Download and zip the latest version from [PNut-TS Releases](https://github.com/ironsheep/PNut-TS/releases) page under the [Assets] dropdown.
- Remove any `C:\Programs\IronSheepProductions\pnut_ts-prior` (the prior version of PNut-TS)
- Rename your existing `C:\Programs\IronSheepProductions\pnut_ts` folder to `C:\Programs\IronSheepProductions\pnut_ts-prior`
- Create a new empty directory `C:\Programs\IronSheepProductions\pnut_ts`
- Unpack the latest downloaded .zip into the newly re-created `C:\Programs\IronSheepProductions\pnut_ts` folder

**NOTE:** We use this move-aside technique for updating the PNut-TS compiler. When a language compiler is updated more frequently it is not uncommon to one or twice a year experience a breaking change in how the new compiler handles your existing code. Assuming the version you are moving aside works well against all your projects, we move it aside and install the new version. Should you find that the new version doesn't work well against one of your projects you will still have the prior version so you can build the project with the older version that would fail with the new version. _You can always skip this move-aside step if you don't care about this issue._

### Installing PNut-Fusion (pnuts) on Windows

PNut-Fusion is one native program, so there is nothing to install beside it: no Node.js, no runtime.

On Windows machines we get the latest binaries by downloading a `pnut-fusion-win-{arch}-{MMmmpp}.zip` file from the [PNut-Fusion Releases](https://github.com/ironsheep/PNut-Fusion/releases) page under the [Assets] dropdown, and unpacking the zip file to produce a `pnut_fusion` folder containing the new version.

#### Install PNut-Fusion

Architecture specific PNut-Fusion .zip files available for Windows:

| Archive Name | Operating System | Architecture | Unpack Leaves
| --- | --- | --- | --- |
| pnut-fusion-win-arm64-{MMmmpp}.zip| Windows | Arm 64 bit | pnut-fusion-win-arm64-{MMmmpp}/ folder holding pnut_fusion/
| pnut-fusion-win-x64-{MMmmpp}.zip| Windows | Intel x86-64 bit | pnut-fusion-win-x64-{MMmmpp}/ folder holding pnut_fusion/

**NOTE:** *where -MMmmpp is the packed release version. (E.g., 000500 means v0.5.0.)*

We use the same root directory as PNut-TS. Unpack the .zip file into `C:\Programs\IronSheepProductions\`. Inside the folder named after the .zip file is the pnut\_fusion folder. Move it out of the .zip-named folder into `C:\Programs\IronSheepProductions\`, then remove the now empty .zip-named folder. In the end you should have a `C:\Programs\IronSheepProductions\pnut_fusion\` folder with a pnuts.exe file within it along with other documentation. You can keep PNut-TS installed beside it.

Finish up by adding `C:\Programs\IronSheepProductions\pnut_fusion` to PATH as described in [add a new PATH element](#os-windows).

#### Update PNut-Fusion

Like we do on the other platforms here's the suggested update strategy:

- Download and zip the latest version from [PNut-Fusion Releases](https://github.com/ironsheep/PNut-Fusion/releases) page under the [Assets] dropdown.
- Remove any `C:\Programs\IronSheepProductions\pnut_fusion-prior` (the prior version of PNut-Fusion)
- Rename your existing `C:\Programs\IronSheepProductions\pnut_fusion` folder to `C:\Programs\IronSheepProductions\pnut_fusion-prior`
- Create a new empty directory `C:\Programs\IronSheepProductions\pnut_fusion`
- Unpack the latest downloaded .zip into the newly re-created `C:\Programs\IronSheepProductions\pnut_fusion` folder

### Installing PNut-Term-TS on Windows

On Windows machines we get the latest binaries by downloading a `pnut-term-ts-{os-arch}-{MMmmpp}.zip` file from the [PNut-Term-TS Releases](https://github.com/ironsheep/PNut-Term-TS/releases) page under the [Assets] dropdown, and unpacking the zip file to produce a `pnut_term_ts` folder containing the new version.

**NOTE**: _The **PNut\_Term\_TS** tool-set does not have a standard install location on Windows. So we will likely have many locations amongst all of us P2 users. You have to take note of where you installed it and then adjust the following examples to point to where your binaries ended up on your file system. Alternatively, it should be safe to just follow what I do in these instructions explicitly. This has the benefit that more of us will be able to help each other out with tools problems as more of us will be set up the same._

Next we move this new version into place.

#### Install PNut-Term-TS

Architecture specific PNut-Term-TS .zip files available for Windows:

| Archive Name | Operating System | Architecture | Unpack Leaves
| --- | --- | --- | --- |
| pnut-term-ts-windows-arm64-{MMmmpp}.zip| Windows | Arm 64 bit | pnut\_term\_ts/
| pnut-term-ts-windows-x64-{MMmmpp}.zip| Windows | Intel x86-64 bit | pnut\_term\_ts/

**NOTE:** *where -MMmmpp is the release version. (E.g., -014303.zip means v1.43.3.)*

Get the latest binaries by downloading a `pnut-term-ts-{os-arch}-{MMmmpp}.zip` file from the [PNut-Term-TS Releases](https://github.com/ironsheep/PNut-Term-TS/releases) page under the [Assets] dropdown.

We are making a new program install location in these steps. We are going to use the same root directory as FlexProp but we have a new vendor. So, Create a new program files directory called `C:\Programs\IronSheepProductions\` and unpack the .zip file into that directory. Depending upon which command you use to do this you may have created a folder named after the .zip file. If this happens then inside that folder is the pnut\_term\_ts folder. Just move it out of the .zip-named folder into this folder. Then remove the now empty .zip-named folder.  In the end you should have a `C:\Programs\IronSheepProductions\pnut\_term\_ts\` folder with a pnut-term-ts.exe file within it along with other documentation.

Finish up by adding `C:\Programs\IronSheepProductions\pnut_term_ts` to PATH as described in [add a new PATH element](#os-windows).

#### Update PNut-Term-TS

Like we do on the other platforms here's the suggested update strategy:

- Download and zip the latest version from [PNut-Term-TS Releases](https://github.com/ironsheep/PNut-Term-TS/releases) page under the [Assets] dropdown.
- Remove any `C:\Programs\IronSheepProductions\pnut_term_ts-prior` (the prior version of PNut-TS)
- Rename your existing `C:\Programs\IronSheepProductions\pnut_term_ts` folder to `C:\Programs\IronSheepProductions\pnut_term_ts-prior`
- Create a new empty directory `C:\Programs\IronSheepProductions\pnut_term_ts`
- Unpack the latest downloaded .zip into the newly re-created `C:\Programs\IronSheepProductions\pnut_term_ts` folder

**NOTE:** We use this move-aside technique for updating the PNut-Term-TS debugger/downloader. When a development tool is updated more frequently it is not uncommon to one or twice a year experience a breaking change in how the new development tool handles your existing code. Assuming the version you are moving aside works well against all your projects, we move it aside and install the new version. Should you find that the new version doesn't work well against one of your projects you will still have the prior version so you can debug the project with the older version that would fail with the new version. _You can always skip this move-aside step if you don't care about this issue._

### Installing PNut on Windows

The PNut compiler/debug tool does not have a standard install location. So we will likely have many locations amongst all of us P2 users. You have to take note of where you installed PNut and then [add a new PATH element](#os-windows) using the windows settings app. to point to where your binaries ended up on your file system.

#### Install PNut

Download the latest .zip file from [PNut/Spin2 Latest Version](https://forums.parallax.com/discussion/171196/.../p1?_ga=2.41234594.1818840425.1671330006-1649768518.1600891894) Forum thread into my **Downloads** folder. Unpack the .zip into its own folder.

Propeller Tool installs into `C:\Program Files (x86)\Parallax Inc\Propeller Tool\`. So I just created a sibling directory: `C:\Program Files (x86)\Parallax Inc\PNut` and copied all of the unpacked files into that directory.

**NOTE:** _if you experience problems with the tasks running PNut it is generally that the .bat files are not identifying the PNut executable by the correct name. At each install check the content of `\PNut\pnut_shell.bat` and `\PNut\pnut_report.bat` and make sure the PNut versioned name is correct with what's in the folder. Occasionally Chip forgets to modify these .bat files before release._

I right-mouse on the PNut\_{version}.exe file and select "**Pin to taskbar**".

I then [add a new PATH element](#os-windows) using the windows settings app. to point to where your binaries ended up on your file system. In my case I added a path segment pointing to ``C:\Program Files (x86)\Parallax Inc\PNut``.

#### Update PNut

I haven't found the need to keep any prior version. I simply:

- Download the latest version of PNut from [PNut/Spin2 Latest Version](https://forums.parallax.com/discussion/171196/.../p1?_ga=2.41234594.1818840425.1671330006-1649768518.1600891894) into my **Downloads** folder
- Unpack the .zip file
- In my taskbar I right-mouse on the PNut icon and select "**Unpin from taskbar**"
- Select all content within `C:\Program Files (x86)\Parallax Inc\PNut\` and Delete it
- Move all of unpacked content into the now empty folder `C:\Program Files (x86)\Parallax Inc\PNut`
- I right-mouse on the newly copied PNut\_{version}.exe file and select "**Pin to taskbar**".

**NOTE:** _if you experience problems with the tasks running PNut it is generally that the .bat files are not identifying the PNut executable by the correct name. At each install check the content of `\PNut\pnut_shell.bat` and `\PNut\pnut_report.bat` and make sure the PNut versioned name is correct with what's in the folder. Occasionally Chip forgets to modify these .bat files before release._

### Setting paths for your P2 Compilers/Tools

Once we've installed our compiler(s) we need to make sure that all users can use them from the command line. We do this by adding the path to each compiler to the System Environment settings PATH variable.

We have four compilers and new PNut-Term-TS mentioned above. If you are using the paths I use then we have:

| Compiler | Path
| --- | --- |
| FlexProp | C:\Programs\TotalSpectrum\FlexProp
| PNut-TS | C:\Programs\IronSheepProductions\pnut_ts
| PNut-Fusion (pnuts) | C:\Programs\IronSheepProductions\pnut_fusion
| PNut-Term-TS | C:\Programs\IronSheepProductions\pnut\_term\_ts
| PNut | C:\Program Files (x86)\Parallax Inc\PNut

#### OS: Windows

On windows the search path for programs is maintained by the **Windows Settings App.** Open Window Settings and search for "environment" and you should see two choices: "**Edit the system environment variables**" and "**Edit environment variables for your account**". If you want the tools to work for all users on this Windows machine (Preferred) then adjust the PATH values by editing the "**system environment variables**". If, instead, you only need the tools to work for your account then edit the "environment variables for your account".

**NOTE** _the above is referring to **Windows 10** settings names. On earlier versions of Windows the concept is the same. Locate the environment values and make the appropriate changes._

From here on, when we run in terminal windows, we can invoke the FlexProp, pnut-ts, pnuts, pnut-term-ts, and PNut binaries by name without using the path to them.

**NOTE:** The PNut-TS executable is named `pnut-ts`. For backwards compatibility, a `pnut_ts` alias is also provided, so existing scripts will continue to work. The PNut-Fusion executable is named `pnuts`, and `pnut-fusion` is a second name for the same program.

## Tasks in VScode

A Task is how we integrate with External tools in VScode.

See: [VSCode "Tasks" Reference Page](https://code.visualstudio.com/docs/editor/tasks)

There are a number of types of tasks and places Task definitions live. These include [Auto-detected Tasks](https://code.visualstudio.com/docs/editor/tasks#_task-autodetection), [User level tasks](https://code.visualstudio.com/docs/editor/tasks#_user-level-tasks), and [Custom Tasks](https://code.visualstudio.com/docs/editor/tasks#_custom-tasks). Tasks when run, can be crafted to depend upon the running of other tasks See: [Compound Tasks](https://code.visualstudio.com/docs/editor/tasks#_compound-tasks) Some tasks can be [run in background](https://code.visualstudio.com/docs/editor/tasks#_background-watching-tasks) such as file watchers which execute when a file has been changed.

When you run VScode on multiple operating systems and want to be able to run a projects tasks on whichever machine you are on then you can specify os-specific alternatives to be used withing the task. See [Operating system specific properties](https://code.visualstudio.com/docs/editor/tasks#_operating-system-specific-properties)

Another VSCode mechanism we are determining if it will be useful is the: [Task Provider Extension](https://code.visualstudio.com/api/extension-guides/task-provider). If we find this is useful we can add a Task Provider element to our existing extension in order to facilitate our updating task files we use for P1 and P2 development.

### Invoking tasks

Tasks can be invoked with the search, identify, run technique or they can have keyboard shortcuts assigned to them.

A project can have a single default build task which is, by default, invoked with command-shift-B.

We'll configure our compileP2 task to be the default.

We'll add a downloadP2 task and assign command-shift-D to it. It will depend upon the compile task which makes it run first and then we download the newly compiled result.

We'll add a flashP2 task and assign command-shift-F to it. It will depend upon the compile task which makes it run first and then we download the newly compiled result and write it to FLASH.

### Adding the P2 Tasks

To define the tasks we are going to use with our P2 development in most of our projects we place the task definitions in a central "User Tasks" .json file.

To get to this file type in **Ctrl+Shift+P** (Cmd+Shift+P on mac) to get to the command search dialog. Then type in "tasks". Lower down in the resulting filtered list you should now see "**Tasks: Open User Tasks**". If prompted for a **Task Template**, select **Others**. Select it and you should now have a file open in the editor which should contain at least:

```json
{
  // See https://go.microsoft.com/fwlink/?LinkId=733558
  // for the documentation about the tasks.json format
  "version": "2.0.0",
  "tasks": []
}
```

In between the [] you can place your new task definitions. You should end up with something like:

```json
{
  // See https://go.microsoft.com/fwlink/?LinkId=733558
  // for the documentation about the tasks.json format
  "version": "2.0.0",
  "tasks": [
    {
      "label": "compileP2",
      "type": "shell",
      "command": "\"${config:spin2.fSpecCompiler}\" ${command:spinExtension.getCompilerArguments} \"${fileBasename}\"",
      "args": [],
      "options": {
        "cwd": "${config:spin2.fDirSource}"
      },
      "problemMatcher": {
        "owner": "Spin2",
        "fileLocation": ["autoDetect", "${config:spin2.fDirSource}"],
        "pattern": {
          "regexp": "^(.*):(\\d+):\\s*(warning|error):\\s*(.*)$",
          "file": 1,
          "line": 2,
          "severity": 3,
          "message": 4
        }
      },
      "presentation": {
        "panel": "dedicated",
        "focus": false,
        "showReuseMessage": false,
        "echo": true,
        "clear": true,
        "close": false,
        "reveal": "always",
        "revealProblems": "onProblem"
      },
      "group": {
        "kind": "build",
        "isDefault": true
      }
    },
    {
      "label": "compileTopP2",
      "type": "shell",
      "command": "\"${config:spin2.fSpecCompiler}\" ${command:spinExtension.getCompilerArguments} \"${config:spin2.fNameTopLevel}\"",
      "args": [],
      "options": {
        "cwd": "${config:spin2.fDirSource}"
      },
      "problemMatcher": {
        "owner": "Spin2",
        "fileLocation": ["autoDetect", "${config:spin2.fDirSource}"],
        "pattern": {
          "regexp": "^(.*):(\\d+):\\s*(warning|error):\\s*(.*)$",
          "file": 1,
          "line": 2,
          "severity": 3,
          "message": 4
        }
      },
      "presentation": {
        "panel": "dedicated",
        "focus": false,
        "showReuseMessage": false,
        "echo": true,
        "clear": true,
        "close": false,
        "reveal": "always",
        "revealProblems": "onProblem"
      },
      "group": {
        "kind": "build",
        "isDefault": true
      }
    },
    {
      "label": "downloadP2",
      "type": "shell",
      "command": "\"${config:spin2.fSpecLoader}\" ${command:spinExtension.getLoaderArguments} \"${config:spin2.optionsBinaryFname}\"",
      "args": [],
      "options": {
        "cwd": "${config:spin2.fDirSource}"
      },
      "problemMatcher": {
        "owner": "Spin2",
        "fileLocation": ["autoDetect", "${config:spin2.fDirSource}"],
        "pattern": {
          "regexp": "^(.*):(\\d+):\\s*(warning|error):\\s*(.*)$",
          "file": 1,
          "line": 2,
          "severity": 3,
          "message": 4
        }
      },
      "presentation": {
        "panel": "dedicated",
        "focus": false,
        "showReuseMessage": false,
        "echo": true,
        "clear": true,
        "close": false,
        "reveal": "always",
        "revealProblems": "onProblem"
      },
      "group": {
        "kind": "test",
        "isDefault": true
      }
    }
  ]
}
```

This provides the following **Build** and **Test** tasks:

Under **Task: Run Build Task**:

- CompileP2 - Compile current file
- CompileTopP2 - Compile the top-file of this project

Under **Task: Run Test Task**:

- DownloadP2 - Download the binary to RAM/FLASH in our connected P2

As written, **downloadP2** for flexspin will always be preceded by a compileTopP2.


### Custom Keybindings

This new build system no longer uses custom keybindings. However, when migrating from the older build support we used you should remove any older P2 related keybindings as they can interfere with correct operation of the new build support.

The custom key bindings are found in the `keybindings.json` file.

To get to this file type in **Ctrl+Shift+P** (Cmd+Shift+P on mac) to get to the command search dialog. Then type in "keyboard". Lower down in the resulting filtered list you should now see "**Preferences: Open Keyboard Shortcuts (JSON)**".  Select it and you should now have a file open in the editor which should contain something like:

```json
// Place your key bindings in this file to override the defaultsauto[]
[
]
```

**NOTE**: If you find entries like the following, then they need to be **removed**.

```json

  {
    "key": "ctrl+shift+d",
    "command": "workbench.action.tasks.runTask",
    "args": "downloadP2"
  },
  {
    "key": "ctrl+shift+f",
    "command": "workbench.action.tasks.runTask",
    "args": "flashP2"
  },
  {
    "key": "F8",
    "command": "workbench.action.tasks.build",
    "args": "compileP2"
  },
  {
    "key": "F10",
    "command": "workbench.action.tasks.runTask",
    "args": "downloadP2"
  },
  {
    "key": "F11",
    "command": "workbench.action.tasks.runTask",
    "args": "flashP2"
  }

```

If you still want to use these keys for build shortcuts, then you should remove the entries, and interactively specify keystrokes in the **Keyboard Shortcuts** editor. It will make entries that are correct for the new build system.


### Adding our notion of Top-level file for tasks to use

In order to support our notion of top-level file and to prevent us from occasionally compiling and downloading a file other than the project top-level file we've adopted the notion of adding a CompileTopP2 (CompileTopPNut2) build task a DownloadP2 (DownloadPNut2) download task, and in some cases a FlashP2 (FlashPNut2) task.

When we request a download or flash the automation will first compile the top-level project source which produces a new binary. It is this new binary that will be downloaded/flashed.

We have multiple tasks that need to know the name of our top-level file. So we add a new settings file with a `spin2.fNameTopLevel` value to our project:

**.vscode/settings.json** file contains the following contents:

```json
{
  "spin2.fNameTopLevel": "jm_p2-es_matrix_control_demo.spin2"
}
```

Once we have this file in place, then our `tasks.json` file can access this value using the form: `${config:spin2.fNameTopLevel}`

**NOTE**: The value can include the `.spin` or `.spin2` file extension. A bare name takes the extension of the one file that exists. If both name.spin and name.spin2 exist, or neither does, the build stops with an error that names the reason.

You need to find the line containing "jm\_p2-es\_matrix\_control\_demo.spin2" and replace it with the name of your top-level file (with its `.spin` or `.spin2` extension, or bare).



## Did I miss anything?

If you have questions about something not covered here let me know and I'll add more narrative here.

*-Stephen*

## License

Licensed under the MIT License. <br>
<br>
Follow these links for more information:

### [Copyright](copyright) | [License](LICENSE)

[maintenance-shield]: https://img.shields.io/badge/maintainer-stephen%40ironsheep%2ebiz-blue.svg?style=for-the-badge

[license-shield]: https://img.shields.io/badge/License-MIT-yellow.svg
