# Deployment and shortcuts

Publish only the reviewed `docs/` directory on GitHub Pages from `main`. The directory includes `.nojekyll` and a static index with relative asset URLs. Keep `source.js` as the empty placeholder, `sample.js` fictional, and real note folders outside the repository. Serve the demo under its project subpath. The public site disables folder selection. Check map navigation, search, notes, the timeline, a reload, and desktop and phone layouts.

## Asset checks

Use HTTP GET on the deployed HTTPS URL and each versioned asset in the HTML or manifest. Expect status 200. Inspect the actual bytes and dimensions as well as response types.

| Path under the site | Expected media and dimensions |
| --- | --- |
| `index.html` | HTML |
| `app.js`, `library.js`, `sample.js`, `source.js`, `styles.css` | JavaScript and CSS |
| `manifest.webmanifest` | Web manifest JSON with relative start URL and scope |
| `assets/favicon.ico` | Windows icon with 16, 32, 48 and 256 px square frames |
| `assets/shortcut-icon.ico` | Windows icon with one 256 px square frame |
| `assets/brain-map-icon.svg` | SVG |
| `assets/favicon-16.png`, `assets/favicon-32.png` | PNG, 16 and 32 px square |
| `assets/apple-touch-icon.png` | PNG, 180 px square |
| `assets/brain-map-icon-192.png`, `assets/brain-map-icon-512.png` | PNG, 192 and 512 px square |

Increment the asset version in the HTML and manifest when replacing the artwork. Keep the single-frame icon on `rel="shortcut icon"`.

## Windows verification

Open the deployment in Firefox and drag the site identity icon to the desktop. Inspect the new `.url` target and its displayed icon. Launch the shortcut and check the default browser. A stale or generic Firefox icon is a failed icon check. From the source checkout, run the following in Windows PowerShell for a fallback that opens the deployed sample.

```powershell
& '.\Create Desktop Shortcut.ps1' -Demo
```

The local version uses `Create Desktop Shortcut.cmd` beside the extracted or installed files. Each run creates a unique name for both the shortcut and its local 256 px ICO. Check the new icon visually before removing a previous shortcut. No browser reset is needed.

## Release checks

Build in a clean directory. Inspect the source tree and release contents, run the tests in the README and use synthetic notes to verify setup, refresh, removal and the extracted ZIP. Match versioned filenames to a single tag. Verify both public downloads against the checksum file and the local build. Confirm the repository About website and README demo links both lead to the final deployment.
