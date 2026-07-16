const express = require('express');
const router = express.Router();
const si = require('systeminformation');
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);

async function getGpuStats() {
    try {
        const { stdout } = await execPromise('nvidia-smi --query-gpu=name,utilization.gpu,memory.used,memory.total --format=csv,noheader,nounits');
        const lines = stdout.trim().split('\n');
        if (lines.length > 0) {
            const parts = lines[0].split(',');
            if (parts.length >= 4) {
                return {
                    name: parts[0].trim(),
                    gpuLoad: parseFloat(parts[1]),
                    vramUsed: parseFloat(parts[2]),
                    vramTotal: parseFloat(parts[3])
                };
            }
        }
    } catch (e) {
        return null;
    }
    return null;
}

router.get('/hardware', async (req, res) => {
    try {
        const cpu = await si.cpu();
        const mem = await si.mem();
        const osInfo = await si.osInfo();
        const gpuStats = await getGpuStats();
        
        let gpus = [];
        if (gpuStats) {
            gpus.push(`${gpuStats.name} (${Math.round(gpuStats.vramTotal / 1024)} GB VRAM)`);
        } else {
            const graphics = await si.graphics();
            gpus = graphics.controllers.map(g => `${g.model} (${Math.round(g.vram / 1024) || '?'} GB VRAM)`);
        }
        
        res.json({
            cpu: `${cpu.manufacturer} ${cpu.brand}`,
            cores: cpu.physicalCores,
            threads: cpu.cores,
            memory: `${Math.round(mem.total / (1024 ** 3))} GB`,
            gpus: gpus,
            os: `${osInfo.distro} ${osInfo.release} (${osInfo.arch})`
        });
    } catch(err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/stats', async (req, res) => {
    try {
        const cpuLoad = await si.currentLoad();
        const mem = await si.mem();
        const gpuStats = await getGpuStats();
        
        const stats = {
            cpu: cpuLoad.currentLoad || 0,
            ramUsed: mem.active || mem.used,
            ramTotal: mem.total,
            gpu: 0,
            vramUsed: 0,
            vramTotal: 0
        };
        
        if (gpuStats) {
            stats.gpu = gpuStats.gpuLoad;
            stats.vramUsed = gpuStats.vramUsed * 1024 * 1024; // Convert MB to Bytes
            stats.vramTotal = gpuStats.vramTotal * 1024 * 1024;
        }
        
        res.json(stats);
    } catch(err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
