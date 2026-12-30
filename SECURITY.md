# Security

## Reporting a problem

Please report a security problem privately: on this repository's **Security** tab, choose **Report a vulnerability**. Do not open a public issue for it. You should hear back within a week. This is a one-person project, so a fix may take a little longer than that.

The latest release is the only version that gets fixes.

## What counts

The page shows whatever is in its data file, and the data file may have been written by someone else or by a program. So these are security problems, and reports of them are welcome:

- text or an address in a data file that runs script in the page, in either build;
- a data file that the validator passes and that breaks the single-file page;
- a link to a map (the part of the address after `#`) that runs script or freezes the page;
- a data file or a map source file that makes the build scripts write outside their output folder.

"Deploying safely" in the [README](README.md) describes the defenses and how to host the page.
