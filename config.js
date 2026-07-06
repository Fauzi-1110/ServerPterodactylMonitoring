globalThis.domain = "https://yourdomain"
globalThis.apikey = "ptlc_"
globalThis.serverId = "" //server id yang akan di akses/monitoring

//data teks yang mengandung ini bakal di abaikan di console output
globalThis.ignoreList = [
    "startup",
    "Pterodactyl Daemon",
    "container@pterodactyl",
    "package",
    "npm audit",
    "npm install",
    ".git",
    "npm fund",
    "[1G[0K",
    "up to date",
    "To address all issues",
    "> node index.js",
    "vulnerabilities",
    "for line in"
]
//data yang mengandung teks ini di output wajib ada di log
globalThis.allowList = [
    "home/container",
    "ReferenceError",
    "Exit code"
]

globalThis.consoleStatsTime = 60//waktu console.log stats dalam detik