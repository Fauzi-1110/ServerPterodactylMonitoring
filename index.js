import "./config.js"
import Websocket from "ws"
import fs from "fs"
import moment from "moment-timezone"
import c from "chalk"

const dataServer = {}
let isConnecting = false, socket = null, interval = null, lastGetStat = Date.now()

const log = {
    system: (...txt) => console.log(c.blue(txt.join(" "))),
    data: (...txt) => console.log(c.green(txt.join(" "))),
    warn: (...txt) => console.log(c.red(txt.join(" "))),
    normal: (...txt) => console.log(txt.join(" ")),
    process: (...text) => process.stdout.write(text.join(" "))
}
const send = (event, ...args) => socket.send(JSON.stringify({
    event: event,
    args: [...args]
}))


const nowSecond = function() {
    return Math.floor(Date.now() / 1000)
}


//handle variable
const handle = {
    dataServerPterodactyl: async function(){
        //log ambil data
        log.process(c.blue("Memuat proses data server..."))
        
        //ambil data dari API
        const req = await fetch(`${globalThis.domain}/api/client/servers/${globalThis.serverId}/websocket`, {
            method: "GET",
            headers: {
                "Authorization": "Bearer " +globalThis.apikey,
                'Accept': 'Application/vnd.pterodactyl.v1+json'
            }, 
        })
        const res = await req.json()
        //set datanya
        dataServer.token = res.data.token
        dataServer.socket = res.data.socket
        
        log.process(c.blue("\rBerhasil mengambil data server!\n"))
    },
    
    connect: async function(){
        await this.dataServerPterodactyl()
        
        //buat koneksi
        socket = new Websocket(dataServer.socket, {
            headers: {
                "Authorization": "Bearer " + dataServer.token,
                "Origin": globalThis.domain
            }
        })
        
        socket.on("open", () => this.open())
        socket.on("message", (data) => this.message(data))
        socket.on("close", (...data) => this.close(...data))
        socket.on("error", (...er) => this.error(...er))
    },
    
    open: function(){
        send("auth", dataServer.token)
        send("send command", "Websocket berhasil terhubung ✅")
        
        interval = setInterval(() => {
            log.system(`ready code: ${socket.readyState}`)
            
            //antisipasi crash atau putus tiba"
            if(Date.now() - lastGetStat > 5*60*1000) socket.terminate() // putus secara paksa
        }, 30000) //jalan tiap 30 detik sekali
    },
    
    message: async function(data){
        data = JSON.parse(data.toString())
        const e = data.event, args = data.args
        
        //abaikan
        if(e === "stats" && Math.floor(Date.now() / 1000) % globalThis.consoleStatsTime !== 0) return
         
        switch(e){
            case "auth success": {
                log.system("\nWebsocket berhasil terhubung ke server!")
                
                isConnecting = true //.on
                setTimeout(() => isConnecting = false, 3000) // jadiin mati kalau udah 3 detik karrna brrti udah mateng
            } break
            case "status": {
                const status = args[0]
                log.system("\nStatus update: ")
                log.data("=> ", status)
                
                if(status === "offline") this.errorCheckOff()
            } break
            case "stats": {
                lastGetStat = Date.now()
                const {
                    cpu_absolute, disk_bytes, memory_bytes, memory_limit_bytes,
                    network, state, uptime
                } = JSON.parse(args[0])
                
                let sisa = uptime
                const hari = Math.floor(sisa / (1*24*60*60*1000))
                sisa = uptime % (1*24*60*60*1000)
                const jam = Math.floor(sisa / (1*60*60*1000))
                sisa = sisa % (1*60*60*1000)
                const menit = Math.floor(sisa / (1*60*1000))
                sisa = sisa % (1*60*1000)
                const detik = Math.floor(sisa / 1000)
                
                let toLog = `🟢 Status            : ${state}\n`
                    toLog+= `🧠 RAM               : ${(memory_bytes / 1024 / 1024 / 1024).toFixed(2)} GB / ${(memory_limit_bytes / 1024 / 1024 / 1024).toFixed(2)} GB\n`
                    toLog+= `💾 Disk              : ${(disk_bytes / 1024 / 1024 / 1024).toFixed(2)} GB\n`
                    toLog+= `🖥 CPU                : ${cpu_absolute}%\n`
                    toLog+= `📥 Data diterima (RX): ${(network.rx_bytes / 1024 / 1024).toFixed(2)} MB\n`
                    toLog+= `📤 Data dikirim (TX) : ${(network.tx_bytes / 1024 / 1024).toFixed(2)} MB\n`
                    toLog+= `⏱ Uptime             : ${hari ? `${hari} hari ` : ""}${jam ? `${jam} jam ` : ""}${menit ? `${menit} menit ` : ""}${detik ? `${detik} detik` : ""}\n`
                    
                log.data("\n\n", toLog)
            } break
            case "jwt error": {
                log.warn("JWT Error: ", args[0])
                setTimeout(() => {
                    if(isConnecting) return setTimeout(() => isConnecting = false, 3000) 
                    else socket.close(1000, "JWT Error")
                }, 3000)
            } break
            case "console output": {
                const logs = args[0]
                const time = moment.tz("Asia/Jakarta").format("YYYY/MM/DD UTC+7 HH:mm:ss.SSS")
                const isPerlu = globalThis.allowList.some((x) => logs.includes(x))
                const isLet = globalThis.ignoreList.some((x) => logs.includes(x))
                if(isLet && !isPerlu)return
                
                log.system("\nNew message in console detected:")
                log.data("=> ", logs)
                
                fs.appendFileSync("./log.txt", `\n${logs} [${time}]`)
                if(logs.includes("error") || logs.includes("Error")) setTimeout(() => this.errorCheckOff("output"), 500)
                
            } break
        }
    },
    
    close: function(...data){
        clearInterval(interval)
        data[1].toString()
        const [clsCode, clsReason] = data
        log.warn(`\nKoneksi terputus!\nCode: ${clsCode}\nReason: ${clsReason.toString()}`)
        
        setTimeout(() => {
            if(isConnecting) return //kalau lgi konneckting berhenti (masih proses brrti yang)
            else this.connect() //kalau udah un connect brrti reconnect
        }, 5000)
    },
    
    error: function(...err){
        log.system(...err)
    },
    
    
    //valiadasi
    errorCheckOff: function(from = "offline"){
        const readFile = fs.readFileSync("./log.txt")
        const subS = readFile.toString().split("\n")
        const ms = moment.tz("Asia/Jakarta")
    
        const filterByTime = subS.filter((x, i) => {
            const getTime = x.match(/\d{4}\/\d{2}\/\d{2} UTC\+7 \d{2}:\d{2}:\d{2}.\d{3}/) ?? ["99:99:99.999"]
            const debugTime = moment.tz((getTime[0] ?? "2020/06/29 UTC+7 22:17:11.034"), "YYYY/MM/DD UTC+7 HH:mm:ss.SSS", "Asia/Jakarta")
            const selisih = Number(ms) - (Number(debugTime) || 0)
            return selisih > 0 && selisih < 1000
        })
        console.log(filterByTime.length)
        if(filterByTime.length > 0){
            log.warn("Warning Error! detail: ")
            filterByTime.forEach((x) => log.normal(x))
            
            //bikin ke data
            fs.appendFileSync("./logError.txt", `\n\nError at: ${ms.format("YYYY/MM/DD UTC+7 HH:mm:ss")}`)
            filterByTime.forEach((x) => {
               // console.log("x before: ", x)
                x = x.split(/\[\d{4}\/\d{2}\/\d{2} UTC\+7 \d{2}:\d{2}:\d{2}.\d{3}\]/)[0]
               // console.log("x after: ", x)
                fs.appendFileSync("./logError.txt", "\n"+x)
            })
                
        } else {
            setTimeout(() => send("set state", "start"), 5000)
        }
    }
}

handle.connect()

// CLI feature
process.stdin.on("data", (data) => {
    data = (data.toString()).trim()
    const args = data.split(" ").slice(1)
    const command = data.split(" ")[0]
    const isHelp = ["help", "--help", "-help"].includes(args[0])
    
    switch(command){
        case "help": {
            console.log("\nWelcome To Bot Monitoring server pterodactyl!")
            console.log("Kita memiliki beberapa command disini yaitu: ")
            console.log("=> send  -- Fitur ini digunakan untuk mengirim command/pesan ke server panel yang nantinya akan muncul di terminal/output")
            console.log("=> setStatus  -- Fitur/Command ini berguna untuk mengubah status server dari jauh")
            console.log("=> clearLog -- Digunakan untuk membersihkan file log.txt secara instan")
            console.log("=> clearLogError -- Digunakan untuk membersihkan file logWarn.txt secara instan")
        } break
        
        
        case "send": {
            if(isHelp){
                console.log(`Hai, saya akan membantu anda untuk command send!\nPada command send ini kamu perlu memberikan argument, argument kamu nantinya akan keluar di console server panel pterodactyl kamu!\nContoh penggunaan: send Hai`)
            } else {
                send("send command", args.join(" "))
            }
        } break
        
        case "setStatus": {
            if(isHelp){
                console.log("Fungsi: Berfungsi untuk mengubah status server panel (mati, restart, stop, dan kill)\npilihan: start, restart, stop, kill\nContoh penggunaan: setStatus restart")
            } else {
                if(!["start", "restart", "stop", "kill"].includes(args[0])) return console.log("Pilihan yang dipilih tidak valid! Pilihan valid: start, restart, stop, dan kill")
                else send("set state", args[0])
                
                console.log("Berhasil mengubah status server menjadi: ", args[0])
            }
        } break
        
        case "clearLog": {
            fs.writeFileSync("./log.txt", "")
            console.log("Berhasil membersihkan log!")
        } break
        
        case "clearLogError": {
            fs.writeFileSync("./logError.txt", "")
            console.log("Berhasil memebersihkan logWarn!")
        } break
        
        default: {
            console.log("\nCommand yang kamu cari tidak tersedia!, gunakan \"help\" untuk melihat semua command!")
        }
    }
})