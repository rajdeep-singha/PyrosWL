---
title: Install
group: Start
summary: Windows and Linux installers, checksums, updates, and what the IDE needs.
---
The IDE is one download. It bundles its own Python, the pyros engine and MuJoCo, so it needs neither a Python installation nor ROS 2 to open a robot, check it and simulate it. ROS 2 and Gazebo are used where they are installed.

pyros is by invitation for now. [Ask for an invite](/download); accepting it opens a page with the downloads.

## Requirements

| | Windows | Linux |
| --- | --- | --- |
| System | Windows 10 or 11, 64-bit | Ubuntu 22.04 or newer, Debian with glibc 2.35 or newer |
| Processor | x64 | x64 or arm64 |
| Graphics | WebGL 2 for the 3D view; a software renderer works, more slowly | the same |
| Rights | an ordinary user account | `sudo` for the .deb package |

## Windows

1. Download the installer from [your invite page](/invite).
2. Run it. The installer isn't code-signed yet, so Windows shows a SmartScreen warning. Choose **More info**, then **Run anyway**.
3. Open pyros from the Start menu.

It installs for the current user, in `%LOCALAPPDATA%\Programs\pyros`. The `.zip` on the same page runs from any folder without installing.

## Ubuntu and Debian

In the folder you saved the package to:

```
sudo apt install ./pyros-*-linux-x64.deb
```

On an arm64 machine the file ends in `linux-arm64.deb`. The package adds pyros to the application menu and a `pyros` command to the shell.

For other distributions, use the `.tar.gz`. Ubuntu 23.10 and newer restrict unprivileged user namespaces, which the browser engine's sandbox relies on. The `.deb` takes care of this. With the `.tar.gz`, run once in its folder:

```
sudo chown root chrome-sandbox && sudo chmod 4755 chrome-sandbox
```

## Verify the download

Each release publishes the SHA-256 digests of its files, linked from [your invite page](/invite). In PowerShell:

```
Get-FileHash .\pyros-*-win32-x64.exe -Algorithm SHA256
```

On Linux:

```
sha256sum --ignore-missing -c SHA256SUMS
```

## The command line

The engine is also a package for Python 3.10 or newer on Windows, Linux and macOS. It needs no account and no API key.

```
pip install "pyros-robotics[all]"
pyros --version
```

See [Command line](/docs/cli) for what it does.

## Updates

Once a day the IDE asks `getpyros.com` for the newest version number and offers the download when there is one. The request carries nothing about you or your robots, and `pyros.updates.check` turns it off. Installing a newer version over an older one keeps your settings.

## Privacy

The engine runs on your machine and robot files are analysed there. They leave it only through the agent, and only to the model provider you choose in it. A local model through Ollama keeps them on the machine altogether.
