# App layout

Create one directory per app. Use a lowercase identifier such as `sensor-demo`. Do not place local credentials under an app.

```text
apps/<app-id>/
├── README.md
├── firmware/
│   ├── .dockerignore
│   └── sketch/
│       └── sketch.ino
└── linux/
    ├── .dockerignore
    └── Dockerfile
```

Use [Running Man](running-man/README.md) for the first smoke test. Limit each Docker context to the files the app needs. Set the Linux command in the Dockerfile or `linux/runtime.json`. Document the expected firmware and container behavior in the app README.
