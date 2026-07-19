/** Candle pane height (toolbar + this + levels panel = DEUS_CHART_HEIGHT) */
export const DEUS_CHART_CANVAS_HEIGHT = 460;
export const DEUS_CHART_LEVELS_MAX_HEIGHT = 200;
/** Total iframe height — keep in sync with `--deus-chart-height` in CSS */
export const DEUS_CHART_HEIGHT = 40 + DEUS_CHART_CANVAS_HEIGHT + DEUS_CHART_LEVELS_MAX_HEIGHT;

const CHART_BG = '#0b0e14';
const CHART_BG_PANEL = '#12161f';
const CHART_BG_ELEVATED = '#181c26';

export const DEUS_CHART_WRAPPER_STYLE = {
    width: '100%',
    maxWidth: '100%',
    margin: '16px 0',
    borderRadius: '8px',
    overflow: 'hidden',
    border: '1px solid rgba(255, 255, 255, 0.05)',
    boxShadow: '0 10px 30px rgba(0, 0, 0, 0.5)',
    boxSizing: 'border-box',
    minHeight: '360px',
    aspectRatio: '2.15 / 1',
};

export const DEUS_CHART_IFRAME_STYLE = {
    width: '100%',
    height: '100%',
    border: 'none',
    display: 'block',
    background: CHART_BG,
};

export const NATIVE_DRAWING_TOOLS = {
    fibonacciLine: 'fibonacciSegment',
    fibonacciSegment: 'fibonacciSegment',
    fibonacciCircle: 'fibonacciCircle',
    fibonacciSpiral: 'fibonacciSpiral',
    fibonacciSector: 'fibonacciSpeedResistanceFan',
    fibonacciSpeedResistanceFan: 'fibonacciSpeedResistanceFan',
    fibonacciExtension: 'fibonacciExtension',
    gannBox: 'gannBox',
    horizontalStraightLine: 'horizontalStraightLine',
    horizontalRayLine: 'horizontalRayLine',
    verticalStraightLine: 'verticalStraightLine',
    verticalRayLine: 'verticalRayLine',
    parallelStraightLine: 'parallelStraightLine',
    priceLine: 'priceLine',
    segment: 'segment',
    rayLine: 'rayLine',
    straightLine: 'straightLine',
    trendline: 'segment',
    arrow: 'arrow',
    circle: 'circle',
    rect: 'rect',
    simpleTag: 'simpleTag',
};

/** Tool names the AI may reference in `drawings` JSON */
export const PRO_ANALYSIS_TOOLS = [
    'fibonacciSegment', 'fibonacciExtension', 'fibonacciCircle', 'fibonacciSpiral',
    'fibonacciSpeedResistanceFan', 'gannBox', 'horizontalStraightLine', 'horizontalRayLine',
    'verticalStraightLine', 'parallelStraightLine', 'priceLine', 'segment', 'rayLine',
    'straightLine', 'arrow', 'circle', 'rect',
];

const FIB_TOOLS = new Set([
    'fibonacciSegment',
    'fibonacciCircle',
    'fibonacciSpiral',
    'fibonacciSpeedResistanceFan',
    'fibonacciExtension',
]);

export const TRADINGVIEW_STYLES = {
    layout: {
        backgroundColor: CHART_BG,
        textColor: '#b2b5be',
    },
    grid: {
        show: true,
        horizontal: { show: true, size: 1, color: 'rgba(255, 255, 255, 0.04)' },
        vertical: { show: true, size: 1, color: 'rgba(255, 255, 255, 0.03)' },
    },
    candle: {
        type: 'candle_solid',
        bar: {
            upColor: '#089981',
            downColor: '#f23645',
            noChangeColor: '#787b86',
            upBorderColor: '#089981',
            downBorderColor: '#f23645',
            noChangeBorderColor: '#787b86',
            upWickColor: '#089981',
            downWickColor: '#f23645',
            noChangeWickColor: '#787b86',
        },
        priceMark: {
            show: true,
            high: { show: true, color: '#089981', textSize: 10 },
            low: { show: true, color: '#f23645', textSize: 10 },
            last: {
                show: true,
                upColor: '#089981',
                downColor: '#f23645',
                noChangeColor: '#787b86',
                line: { show: true, style: 'dashed', dashedValue: [4, 4], size: 1 },
                text: { show: true, size: 11, paddingLeft: 4, paddingRight: 4, color: '#ffffff' },
            },
        },
    },
    xAxis: {
        axisLine: { show: true, color: 'rgba(255,255,255,0.08)', size: 1 },
        tickLine: { show: true, color: 'rgba(255,255,255,0.06)', size: 1 },
        tickText: { show: true, color: '#787b86', size: 10 },
    },
    yAxis: {
        axisLine: { show: true, color: 'rgba(255,255,255,0.08)', size: 1 },
        tickLine: { show: true, color: 'rgba(255,255,255,0.06)', size: 1 },
        tickText: { show: true, color: '#787b86', size: 10 },
    },
    separator: { size: 1, color: 'rgba(255,255,255,0.06)' },
    crosshair: {
        show: true,
        horizontal: {
            show: true,
            line: { show: true, style: 'dashed', dashedValue: [4, 3], size: 1, color: 'rgba(255,255,255,0.35)' },
            text: {
                show: true,
                style: 'fill',
                color: '#d1d4dc',
                size: 11,
                backgroundColor: '#363a45',
                borderColor: '#363a45',
            },
        },
        vertical: {
            show: true,
            line: { show: true, style: 'dashed', dashedValue: [4, 3], size: 1, color: 'rgba(255,255,255,0.35)' },
            text: {
                show: true,
                style: 'fill',
                color: '#d1d4dc',
                size: 11,
                backgroundColor: '#363a45',
                borderColor: '#363a45',
            },
        },
    },
    overlay: {
        line: { color: '#b2b5be', size: 1 },
        text: { color: '#ffffff', size: 11, backgroundColor: 'rgba(0, 0, 0, 0.85)' },
    },
};

export function normalizeToolName(tool) {
    if (!tool) return null;
    const key = String(tool).trim();
    const lower = key.toLowerCase();
    return NATIVE_DRAWING_TOOLS[key]
        || NATIVE_DRAWING_TOOLS[lower]
        || Object.entries(NATIVE_DRAWING_TOOLS).find(([alias]) => alias.toLowerCase() === lower)?.[1]
        || key;
}

export function isFibTool(tool) {
    return FIB_TOOLS.has(normalizeToolName(tool));
}

function wantsFibonacciAnalysis(config) {
    if (config?.fib_levels?.length) return true;
    if (config?.show_fibonacci === true) return true;
    return (config?.drawings || []).some((drawing) => isFibTool(drawing.tool || drawing.name));
}

const DEFAULT_FIB_RATIOS = [
    { ratio: 0, label: '0%' },
    { ratio: 0.236, label: '23.6%' },
    { ratio: 0.382, label: '38.2%' },
    { ratio: 0.5, label: '50%' },
    { ratio: 0.618, label: '61.8%' },
    { ratio: 0.786, label: '78.6%' },
    { ratio: 1, label: '100%' },
];

export function parseFibRatio(label) {
    if (label == null) return null;
    const match = String(label).match(/([\d.]+)/);
    if (!match) return null;
    let val = parseFloat(match[1]);
    if (Number.isNaN(val)) return null;
    if (val > 1 && val <= 100) val = val / 100;
    return val;
}

function fibColorForRatio(ratio) {
    if (ratio === 0 || ratio === 1) return '#2962ff';
    if (Math.abs(ratio - 0.618) < 0.001) return '#fbbf24';
    if (Math.abs(ratio - 0.5) < 0.001) return '#089981';
    if (Math.abs(ratio - 0.382) < 0.001) return '#a855f7';
    return '#787b86';
}

function formatPrice(price) {
    const n = Number(price);
    if (Number.isNaN(n)) return '—';
    if (n >= 1000) return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
    if (n >= 1) return n.toFixed(2);
    return n.toFixed(4);
}

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function buildFibRows(config) {
    if (!wantsFibonacciAnalysis(config)) return [];

    const swing = resolveSwingRange(config);
    if (!swing) return [];

    const range = swing.high - swing.low;
    const retraceDown = config.fib_direction === 'down' || config.trend === 'down';
    const rawLevels = config.fib_levels?.length ? config.fib_levels : DEFAULT_FIB_RATIOS;

    return rawLevels
        .map((level) => {
            const label = level.label || level.level || (level.ratio != null ? `${level.ratio}` : '');
            let ratio = level.ratio != null ? parseFloat(level.ratio) : parseFibRatio(label);
            if (ratio == null || Number.isNaN(ratio)) return null;
            if (ratio > 1 && ratio <= 100) ratio = ratio / 100;

            let price = level.price != null ? parseFloat(level.price) : null;
            if (price == null || Number.isNaN(price)) {
                price = retraceDown ? swing.high - range * ratio : swing.low + range * ratio;
            }

            return {
                label: label || `${(ratio * 100).toFixed(1)}%`,
                ratio,
                price,
                color: level.color || fibColorForRatio(ratio),
            };
        })
        .filter(Boolean)
        .sort((a, b) => b.price - a.price);
}

export function buildPriceLadderHtml(fibRows, srLines, symbol, drawings = []) {
    const knownPrices = new Set([
        ...fibRows.map((r) => r.price),
        ...srLines.map((l) => l.price),
    ]);
    const extraLines = [];
    (drawings || []).forEach((drawing) => {
        const tool = normalizeToolName(drawing.tool || drawing.name);
        if (tool !== 'horizontalStraightLine' && tool !== 'priceLine') return;
        const pp = (drawing.points || [])[0];
        const price = pp ? parseFloat(pp.price ?? pp.value) : null;
        if (price == null || Number.isNaN(price) || knownPrices.has(price)) return;
        knownPrices.add(price);
        const isResistance = /resist/i.test(drawing.title || '');
        const isSupport = /support/i.test(drawing.title || '');
        extraLines.push({
            title: drawing.title || drawing.label || 'Level',
            price,
            color: drawing.color || (isSupport ? '#089981' : isResistance ? '#f23645' : '#2962ff'),
        });
    });

    if (!fibRows.length && !srLines.length && !extraLines.length) return '';

    let rows = '';
    if (fibRows.length) {
        rows += '<tr><td colspan="3" class="section">Fibonacci retracement</td></tr>';
        fibRows.forEach((row) => {
            rows += `<tr class="fib-row" style="--row-color:${row.color}"><td class="swatch"></td><td class="lvl">${escapeHtml(row.label)}</td><td class="price">${formatPrice(row.price)}</td></tr>`;
        });
    }
    if (srLines.length) {
        rows += '<tr><td colspan="3" class="section">Support / resistance</td></tr>';
        srLines.forEach((line) => {
            const isResistance = /resist/i.test(line.title || '');
            const isSupport = /support/i.test(line.title || '');
            const color = line.color || (isSupport ? '#089981' : isResistance ? '#f23645' : '#2962ff');
            rows += `<tr class="sr-row" style="--row-color:${color}"><td class="swatch"></td><td class="lvl">${escapeHtml(line.title || 'Level')}</td><td class="price">${formatPrice(line.price)}</td></tr>`;
        });
    }
    if (extraLines.length) {
        rows += '<tr><td colspan="3" class="section">Drawing levels</td></tr>';
        extraLines.forEach((line) => {
            rows += `<tr class="sr-row" style="--row-color:${line.color}"><td class="swatch"></td><td class="lvl">${escapeHtml(line.title)}</td><td class="price">${formatPrice(line.price)}</td></tr>`;
        });
    }

    const head = symbol
        ? `<div class="ladder-head"><span class="ladder-symbol">${escapeHtml(symbol)}</span><span class="ladder-sub">Line details</span></div>`
        : '<div class="ladder-head"><span class="ladder-sub">Line details</span></div>';
    return `<div id="price-ladder" aria-label="Line details">${head}<table>${rows}</table></div>`;
}

export function resolveSwingRange(config) {
    if (config.swing_high != null && config.swing_low != null) {
        const high = parseFloat(config.swing_high);
        const low = parseFloat(config.swing_low);
        if (!Number.isNaN(high) && !Number.isNaN(low) && high !== low) {
            return { high: Math.max(high, low), low: Math.min(high, low) };
        }
    }

    const prices = (config.lines || [])
        .filter((line) => line.price != null)
        .map((line) => parseFloat(line.price))
        .filter((price) => !Number.isNaN(price));

    if (prices.length >= 2) {
        return { high: Math.max(...prices), low: Math.min(...prices) };
    }

    return null;
}

export function buildSrLines(config) {
    return (config.lines || [])
        .filter((line) => line.price != null && !/fib/i.test(line.title || ''))
        .map((line) => {
            const isResistance = /resist/i.test(line.title || '');
            const isSupport = /support/i.test(line.title || '');
            return {
                ...line,
                price: parseFloat(line.price),
                color: line.color || (isSupport ? '#089981' : isResistance ? '#f23645' : '#2962ff'),
            };
        });
}

export function buildDrawings(config) {
    const drawings = [...(config.drawings || [])];

    buildSrLines(config).forEach((line) => {
        const price = parseFloat(line.price);
        const exists = drawings.some((d) => {
            if (normalizeToolName(d.tool || d.name) !== 'horizontalStraightLine') return false;
            const pts = d.points || [];
            return pts.some((p) => parseFloat(p.price ?? p.value) === price);
        });
        if (!exists) {
            const isResistance = /resist/i.test(line.title || '');
            const isSupport = /support/i.test(line.title || '');
            drawings.push({
                tool: 'horizontalStraightLine',
                title: line.title || 'Level',
                color: line.color || (isSupport ? '#089981' : isResistance ? '#f23645' : '#2962ff'),
                points: [{ price }],
            });
        }
    });

    return drawings;
}

const CHART_TIMEFRAMES = [
    { id: '1m', label: '1m' },
    { id: '5m', label: '5m' },
    { id: '15m', label: '15m' },
    { id: '1h', label: '1H' },
    { id: '4h', label: '4H' },
    { id: '1d', label: '1D' },
    { id: '1w', label: '1W' },
];

function normalizeChartInterval(raw) {
    const key = String(raw || '1d').trim().toLowerCase();
    const map = {
        '1m': '1m', '1min': '1m', 'm1': '1m',
        '5m': '5m', '5min': '5m',
        '15m': '15m', '15min': '15m',
        '1h': '1h', '60m': '1h', 'h1': '1h',
        '4h': '4h', '240m': '4h',
        '1d': '1d', 'd': '1d', 'day': '1d', 'daily': '1d',
        '1w': '1w', 'w': '1w', 'week': '1w', 'weekly': '1w',
    };
    return map[key] || '1d';
}

/** Detect chart JSON from model output (trading/json/plain fenced blocks). */
export function tryParseTradingChartConfig(text) {
    const raw = String(text || '').trim();
    if (!raw.startsWith('{') || !raw.endsWith('}')) return null;
    try {
        const config = JSON.parse(raw);
        if (!config || typeof config !== 'object' || Array.isArray(config)) return null;
        const sym = config.symbol || config.ticker || config.pair;
        if (!sym || (typeof sym !== 'string' && typeof sym !== 'number')) return null;
        return {
            ...config,
            symbol: String(sym).replace(/[^A-Za-z0-9]/g, '').toUpperCase() || String(sym),
            exchange: config.exchange || config.market || 'BINANCE',
        };
    } catch {
        return null;
    }
}

export function buildTradingChartHtml(config) {
    const symbol = config.symbol || 'BTCUSDT';
    const exchange = config.exchange || 'BINANCE';
    const defaultInterval = normalizeChartInterval(config.interval || config.timeframe || config.period);
    const swing = resolveSwingRange(config);
    const fibRows = buildFibRows(config);
    const srLines = buildSrLines(config);
    const drawings = buildDrawings(config);
    const priceLadderHtml = buildPriceLadderHtml(fibRows, srLines, symbol, drawings);
    const proToolsJson = JSON.stringify(PRO_ANALYSIS_TOOLS);
    const tfButtonsHtml = CHART_TIMEFRAMES.map((tf) => {
        const active = tf.id === defaultInterval ? ' active' : '';
        return `<button type="button" class="tf-btn${active}" data-interval="${tf.id}" title="${tf.label}">${tf.label}</button>`;
    }).join('');
    const tvStylesJson = JSON.stringify(TRADINGVIEW_STYLES).replace(/</g, '\\u003c');
    const analysisPayload = JSON.stringify({
        swing: swing ? {
            high: swing.high,
            low: swing.low,
            high_time: config.swing_high_time,
            low_time: config.swing_low_time,
        } : null,
        fibRows,
        srLines,
        drawings,
    })
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/</g, '\\u003c');

    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=1.0,minimum-scale=1.0">
    <script src="https://cdn.jsdelivr.net/npm/klinecharts/dist/klinecharts.min.js"></script>
    <style>
        html, body { margin: 0; padding: 0; background: ${CHART_BG}; color: #d1d4dc; font-family: -apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif; overflow: hidden; width: 100%; height: 100%; }
        #chart-wrapper { position: relative; display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 100%; background: ${CHART_BG}; }
        #deus-chart-toolbar {
            display: flex; align-items: center; gap: 6px; flex-shrink: 0;
            height: 40px; padding: 0 10px; box-sizing: border-box;
            background: ${CHART_BG_PANEL};
            border-bottom: 1px solid rgba(255,255,255,0.08); z-index: 30;
        }
        #deus-chart-toolbar .tb-symbol { font-weight: 600; font-size: 13px; color: #f0f3fa; letter-spacing: 0.02em; }
        #deus-chart-toolbar .tb-exchange { font-size: 10px; color: #787b86; text-transform: uppercase; padding: 2px 6px; border: 1px solid rgba(255,255,255,0.12); border-radius: 3px; }
        #tb-timeframes { display: flex; align-items: center; gap: 2px; margin-left: 6px; padding-left: 8px; border-left: 1px solid rgba(255,255,255,0.08); }
        #tb-timeframes .tf-btn {
            min-width: 28px; height: 24px; padding: 0 6px; border-radius: 3px;
            border: 1px solid transparent; background: transparent; color: #787b86;
            font-size: 11px; font-weight: 600; line-height: 1; cursor: pointer;
        }
        #tb-timeframes .tf-btn:hover { color: #d1d4dc; background: rgba(255,255,255,0.06); }
        #tb-timeframes .tf-btn.active { color: #fff; background: #2962ff; border-color: #2962ff; }
        #deus-chart-toolbar .tb-spacer { flex: 1; }
        #deus-chart-toolbar .tb-btn {
            min-width: 32px; height: 28px; padding: 0 8px; border-radius: 4px;
            border: 1px solid #2a3140; background: #1a1f2b; color: #d1d4dc;
            font-size: 14px; line-height: 1; cursor: pointer;
        }
        #deus-chart-toolbar .tb-btn:hover { background: #1f2430; border-color: #2f3644; color: #fff; }
        #deusLiveBtn {
            min-width: 46px;
            font-size: 11px;
            font-weight: 700;
            letter-spacing: 0.06em;
            text-transform: uppercase;
        }
        #deusLiveBtn.live-active {
            color: #34d399;
            background: rgba(8, 153, 129, 0.16);
            border-color: rgba(8, 153, 129, 0.55);
            animation: livePulse 2.2s ease-in-out infinite;
        }
        @keyframes livePulse {
            0%, 100% { box-shadow: 0 0 0 0 rgba(8, 153, 129, 0.25); }
            50% { box-shadow: 0 0 0 4px rgba(8, 153, 129, 0.06); }
        }
        #chart-main {
            display: flex; flex: 1 1 auto;
            min-height: 180px; width: 100%; overflow: hidden;
        }
        #deus-draw-bar {
            width: 38px; flex-shrink: 0; display: flex; flex-direction: column; gap: 4px;
            padding: 6px 4px; background: ${CHART_BG_PANEL}; border-right: 1px solid rgba(255,255,255,0.08); z-index: 20;
        }
        #deus-draw-bar .draw-btn {
            width: 30px; height: 30px; border-radius: 4px; border: 1px solid #2a3140;
            background: #1a1f2b; color: #d1d4dc; font-size: 13px; cursor: pointer; line-height: 1;
        }
        #deus-draw-bar .draw-btn:hover { background: rgba(41, 98, 255, 0.2); border-color: #2962ff; color: #fff; }
        #chart-pane { flex: 1; min-width: 0; position: relative; background: ${CHART_BG}; }
        #chart-container { width: 100%; height: 100%; background: ${CHART_BG}; }
        #line-overlay { position: absolute; inset: 0; pointer-events: none; z-index: 8; overflow: hidden; }
        #line-overlay svg { position: absolute; inset: 0; width: 100%; height: 100%; }
        .deus-hline {
            position: absolute; left: 0; right: 56px; height: 0;
            border-top-width: 1px; border-top-style: solid;
        }
        .deus-hline.key { border-top-width: 1px; }
        .deus-hline.dashed { border-top-style: dashed; }
        .deus-hline-label {
            position: absolute; right: 0; top: -10px; font-size: 10px; font-weight: 600;
            padding: 1px 5px; border-radius: 3px; background: rgba(30, 34, 45, 0.92); color: #fff;
        }
        #price-ladder {
            flex-shrink: 0;
            width: 100%;
            box-sizing: border-box;
            background: ${CHART_BG_PANEL};
            border-top: 1px solid rgba(255,255,255,0.06);
            max-height: min(${DEUS_CHART_LEVELS_MAX_HEIGHT}px, 32vh);
            overflow-x: hidden;
            overflow-y: auto;
            pointer-events: auto;
            scrollbar-width: thin;
            scrollbar-color: rgba(255, 255, 255, 0.22) rgba(255, 255, 255, 0.05);
        }
        #price-ladder::-webkit-scrollbar { width: 6px; }
        #price-ladder::-webkit-scrollbar-track {
            background: rgba(255, 255, 255, 0.04);
            border-radius: 3px;
            margin: 4px 0;
        }
        #price-ladder::-webkit-scrollbar-thumb {
            background: rgba(255, 255, 255, 0.18);
            border-radius: 3px;
            border: 1px solid rgba(0, 0, 0, 0.35);
        }
        #price-ladder::-webkit-scrollbar-thumb:hover { background: rgba(255, 255, 255, 0.3); }
        #price-ladder .ladder-head {
            display: flex; justify-content: space-between; align-items: baseline;
            padding: 8px 10px 6px; border-bottom: 1px solid rgba(255,255,255,0.06);
            background: ${CHART_BG_ELEVATED};
            position: sticky; top: 0; z-index: 2;
        }
        #price-ladder .ladder-symbol { font-size: 12px; font-weight: 700; color: #f0f3fa; }
        #price-ladder .ladder-sub { font-size: 9px; color: #787b86; text-transform: uppercase; letter-spacing: 0.06em; }
        #price-ladder table { width: 100%; border-collapse: collapse; font-size: 12px; line-height: 1.4; }
        #price-ladder td { padding: 4px 8px; white-space: nowrap; vertical-align: middle; }
        #price-ladder .section {
            color: #787b86; font-size: 9px; font-weight: 600;
            text-transform: uppercase; letter-spacing: 0.08em;
            padding: 8px 8px 4px; background: rgba(255, 255, 255, 0.03);
        }
        #price-ladder .swatch { width: 4px; padding: 0; background: var(--row-color, #787b86); }
        #price-ladder .lvl { color: #b2b5be; text-align: left; font-weight: 500; }
        #price-ladder .price {
            color: #ffffff; text-align: right; font-weight: 600;
            font-variant-numeric: tabular-nums;
        }
        #price-ladder tr.fib-row:nth-child(even), #price-ladder tr.sr-row:nth-child(even) { background: rgba(255,255,255,0.02); }
        @media (max-width: 640px) {
            #deus-chart-toolbar { gap: 4px; padding: 0 6px; }
            #deus-chart-toolbar .tb-symbol { font-size: 12px; }
            #tb-timeframes .tf-btn { min-width: 24px; height: 22px; padding: 0 4px; font-size: 10px; }
            #deus-chart-toolbar .tb-btn { min-width: 28px; height: 26px; padding: 0 6px; font-size: 12px; }
            #deusLiveBtn { min-width: 40px; font-size: 10px; }
            #deus-draw-bar { width: 34px; padding: 4px 3px; }
            #deus-draw-bar .draw-btn { width: 26px; height: 26px; font-size: 12px; }
        }
        .loading { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: #2962ff; font-weight: 500; font-size: 14px; z-index: 40; flex-direction: column; gap: 10px; background: rgba(11,14,20,0.92); }
        .spinner { width: 28px; height: 28px; border: 2px solid rgba(41, 98, 255, 0.25); border-top-color: #2962ff; border-radius: 50%; animation: spin 1s linear infinite; }
        @keyframes spin { to { transform: rotate(360deg); } }
    </style>
</head>
<body>
    <div id="loading" class="loading"><div class="spinner"></div><span>Loading chart data...</span></div>
    <div id="chart-wrapper">
        <div id="deus-chart-toolbar">
            <span class="tb-symbol">${escapeHtml(symbol)}</span>
            <span class="tb-exchange">${escapeHtml(exchange)}</span>
            <div id="tb-timeframes">${tfButtonsHtml}</div>
            <div class="tb-spacer"></div>
            <button type="button" class="tb-btn" id="deusLiveBtn" data-action="live" title="Live updates — real-time candles">LIVE</button>
            <button type="button" class="tb-btn" data-action="zoom-in" title="Zoom in">+</button>
            <button type="button" class="tb-btn" data-action="zoom-out" title="Zoom out">−</button>
            <button type="button" class="tb-btn" data-action="reset" title="Reset view">⟲</button>
            <button type="button" class="tb-btn" data-action="fullscreen" title="Fullscreen">⛶</button>
        </div>
        <div id="chart-main">
            <div id="deus-draw-bar" title="Drawing tools">
                <button type="button" class="draw-btn" data-tool="horizontalStraightLine" title="Horizontal line">─</button>
                <button type="button" class="draw-btn" data-tool="segment" title="Trend line">╱</button>
                <button type="button" class="draw-btn" data-tool="rayLine" title="Ray line">↗</button>
                <button type="button" class="draw-btn" data-tool="fibonacciSegment" title="Fibonacci">φ</button>
                <button type="button" class="draw-btn" data-tool="fibonacciExtension" title="Fib extension">φ+</button>
                <button type="button" class="draw-btn" data-tool="parallelStraightLine" title="Parallel channel">═</button>
                <button type="button" class="draw-btn" data-tool="gannBox" title="Gann box">G</button>
            </div>
            <div id="chart-pane">
                <div id="chart-container"></div>
                <div id="line-overlay" aria-hidden="true"></div>
            </div>
        </div>
        ${priceLadderHtml}
    </div>
    <script>
        const TV_STYLES = ${tvStylesJson};
        const NATIVE_DRAWING_TOOLS = ${JSON.stringify(NATIVE_DRAWING_TOOLS)};
        const ANALYSIS = JSON.parse('${analysisPayload}');

        const PRO_TOOLS = ${proToolsJson};

        function normalizeToolName(tool) {
            if (!tool) return null;
            const key = String(tool).trim();
            const lower = key.toLowerCase();
            return NATIVE_DRAWING_TOOLS[key]
                || NATIVE_DRAWING_TOOLS[lower]
                || Object.keys(NATIVE_DRAWING_TOOLS).find(alias => alias.toLowerCase() === lower && NATIVE_DRAWING_TOOLS[alias])
                || key;
        }

        function getChartApi(chart) {
            return chart && typeof chart.createOverlay === 'function' ? chart : null;
        }

        function pixelAt(chart, point, klines) {
            if (!chart || typeof chart.convertToPixel !== 'function') return null;
            const value = point.value != null ? parseFloat(point.value) : parseFloat(point.price);
            if (value == null || Number.isNaN(value)) return null;
            const ts = normalizeTs(point.timestamp ?? point.time);
            const tries = [{ value }];
            if (ts) tries.push({ value, timestamp: ts });
            if (klines && klines.length) {
                tries.push({ value, timestamp: klines[klines.length - 1].timestamp });
                tries.push({ value, timestamp: klines[Math.floor(klines.length / 2)].timestamp });
            }
            for (let i = 0; i < tries.length; i++) {
                try {
                    const out = chart.convertToPixel(tries[i]);
                    const pt = Array.isArray(out) ? out[0] : out;
                    if (pt && pt.y != null && Number.isFinite(pt.y)) return pt;
                } catch (_) { /* try next */ }
            }
            return null;
        }

        function syncHtmlOverlays(chart, klines) {
            const root = document.getElementById('line-overlay');
            if (!root) return;
            root.innerHTML = '';
            const { fibRows, srLines, drawings, swing } = ANALYSIS;
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            const drawnPrices = new Set();

            function addHLine(price, color, label, dashed, width) {
                if (price == null || Number.isNaN(price)) return;
                const pt = pixelAt(chart, { value: price }, klines);
                if (!pt) return;
                drawnPrices.add(price);
                const line = document.createElement('div');
                line.className = 'deus-hline' + (dashed ? ' dashed' : '');
                line.style.top = pt.y + 'px';
                line.style.borderColor = color || '#2962ff';
                line.style.borderTopWidth = (width || 1) + 'px';
                if (label) {
                    const tag = document.createElement('span');
                    tag.className = 'deus-hline-label';
                    tag.textContent = label;
                    tag.style.borderLeft = '3px solid ' + (color || '#2962ff');
                    line.appendChild(tag);
                }
                root.appendChild(line);
            }

            fibRows.forEach((row) => {
                const isKey = Math.abs(row.ratio - 0.618) < 0.001 || row.ratio === 0 || row.ratio === 1;
                addHLine(row.price, row.color, '', false, isKey ? 1 : 1);
            });

            srLines.forEach((line) => addHLine(line.price, line.color, '', true, 1));

            (drawings || []).forEach((drawing) => {
                const tool = normalizeToolName(drawing.tool || drawing.name);
                if (tool === 'horizontalStraightLine' || tool === 'priceLine') {
                    const pp = (drawing.points || [])[0];
                    const price = pp ? parseFloat(pp.price ?? pp.value) : null;
                    addHLine(price, drawing.color, '', /support|resist/i.test(drawing.title || ''), 1);
                    return;
                }
                if (tool === 'fibonacciSegment') return;
                let points = resolveDrawingPoints(drawing, klines, swing);
                if (points.length < 2) return;
                const p1 = pixelAt(chart, points[0], klines);
                const p2 = pixelAt(chart, points[1], klines);
                if (!p1 || !p2) return;
                const el = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                el.setAttribute('x1', p1.x);
                el.setAttribute('y1', p1.y);
                el.setAttribute('x2', p2.x);
                el.setAttribute('y2', p2.y);
                el.setAttribute('stroke', drawing.color || '#2962ff');
                el.setAttribute('stroke-width', '1');
                svg.appendChild(el);
            });

            if (svg.childNodes.length) root.appendChild(svg);
        }

        function bindOverlayRefresh(chart) {
            if (!chart || typeof chart.subscribeAction !== 'function') return;
            const refresh = () => syncHtmlOverlays(chart, currentKlines);
            ['onScroll', 'onZoom', 'onVisibleRangeChange', 'onCrosshairChange'].forEach((action) => {
                try { chart.subscribeAction(action, refresh); } catch (_) { /* ignore */ }
            });
            window.addEventListener('resize', refresh);
        }

        function bindChartResize(chart) {
            const pane = document.getElementById('chart-container');
            if (!pane || !chart) return;
            const refresh = () => {
                try {
                    if (chart.resize) chart.resize();
                } catch (_) { /* ignore */ }
                syncHtmlOverlays(chart, currentKlines);
            };
            window.addEventListener('resize', refresh);
            if (typeof ResizeObserver !== 'undefined') {
                const ro = new ResizeObserver(refresh);
                ro.observe(pane);
                ro.observe(document.getElementById('chart-wrapper') || document.body);
            }
        }

        const VALID_INTERVALS = new Set(['1m', '5m', '15m', '1h', '4h', '1d', '1w']);
        let currentInterval = '${defaultInterval}';
        let currentKlines = [];
        let liveEnabled = false;
        let liveSocket = null;
        let livePollTimer = null;

        function cleanSymbol(symbol) {
            return String(symbol || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
        }

        class BinanceDatafeed {
            async getHistoryKLineData(symbol, interval) {
                const iv = VALID_INTERVALS.has(interval) ? interval : '1d';
                const url = \`https://api.binance.com/api/v3/klines?symbol=\${cleanSymbol(symbol)}&interval=\${iv}&limit=500\`;
                try {
                    const res = await fetch(url);
                    if (!res.ok) return [];
                    return (await res.json()).map(d => ({
                        timestamp: d[0], open: parseFloat(d[1]), high: parseFloat(d[2]),
                        low: parseFloat(d[3]), close: parseFloat(d[4]), volume: parseFloat(d[5]), turnover: parseFloat(d[7])
                    }));
                } catch (e) { return []; }
            }

            async getLatestKLineData(symbol, interval, limit) {
                const iv = VALID_INTERVALS.has(interval) ? interval : '1d';
                const lim = Math.max(1, Math.min(Number(limit) || 2, 10));
                const url = \`https://api.binance.com/api/v3/klines?symbol=\${cleanSymbol(symbol)}&interval=\${iv}&limit=\${lim}\`;
                try {
                    const res = await fetch(url);
                    if (!res.ok) return [];
                    return (await res.json()).map(d => ({
                        timestamp: d[0], open: parseFloat(d[1]), high: parseFloat(d[2]),
                        low: parseFloat(d[3]), close: parseFloat(d[4]), volume: parseFloat(d[5]), turnover: parseFloat(d[7])
                    }));
                } catch (e) { return []; }
            }
        }

        function notifyLiveState(active) {
            try {
                if (window.parent && window.parent !== window) {
                    window.parent.postMessage({ type: 'deus-chart-live', live: !!active }, '*');
                }
            } catch (_) { /* cross-origin */ }
        }

        function updateLiveButton() {
            const btn = document.getElementById('deusLiveBtn');
            if (btn) {
                btn.classList.toggle('live-active', liveEnabled);
                btn.setAttribute('aria-pressed', liveEnabled ? 'true' : 'false');
                btn.title = liveEnabled ? 'Live ON — streaming real-time candles' : 'Live OFF — click to stream real-time candles';
            }
            notifyLiveState(liveEnabled);
        }

        function stopLive() {
            liveEnabled = false;
            if (liveSocket) {
                try { liveSocket.onclose = null; liveSocket.close(); } catch (_) { /* ignore */ }
                liveSocket = null;
            }
            if (livePollTimer) {
                clearInterval(livePollTimer);
                livePollTimer = null;
            }
            updateLiveButton();
        }

        function applyLiveCandle(chart, candle) {
            if (!chart || !candle || candle.timestamp == null) return;
            if (!currentKlines.length) {
                currentKlines = [candle];
            } else {
                const last = currentKlines[currentKlines.length - 1];
                if (last.timestamp === candle.timestamp) {
                    currentKlines[currentKlines.length - 1] = candle;
                } else if (candle.timestamp > last.timestamp) {
                    currentKlines.push(candle);
                    if (currentKlines.length > 520) currentKlines.shift();
                } else {
                    return;
                }
            }
            window.deusKlines = currentKlines;
            if (typeof chart.updateData === 'function') {
                chart.updateData(candle);
            } else if (typeof chart.applyMoreData === 'function' && currentKlines.length > 1) {
                chart.applyMoreData([candle]);
            }
            syncHtmlOverlays(chart, currentKlines);
        }

        function startLivePoll(chart, symbol, interval) {
            if (livePollTimer) clearInterval(livePollTimer);
            const datafeed = new BinanceDatafeed();
            const poll = async () => {
                if (!liveEnabled) return;
                const latest = await datafeed.getLatestKLineData(symbol, interval, 2);
                if (!latest.length) return;
                applyLiveCandle(chart, latest[latest.length - 1]);
                if (liveEnabled && chart.scrollToRealTime) chart.scrollToRealTime(0);
            };
            livePollTimer = setInterval(poll, 4000);
            poll();
        }

        function startLive(chart, symbol, interval) {
            stopLive();
            liveEnabled = true;
            updateLiveButton();

            const sym = cleanSymbol(symbol).toLowerCase();
            const iv = VALID_INTERVALS.has(interval) ? interval : '1d';
            const stream = sym + '@kline_' + iv;

            try {
                liveSocket = new WebSocket('wss://stream.binance.com:9443/ws/' + stream);
                liveSocket.onopen = () => { updateLiveButton(); };
                liveSocket.onmessage = (ev) => {
                    if (!liveEnabled) return;
                    try {
                        const msg = JSON.parse(ev.data);
                        const k = msg && msg.k;
                        if (!k) return;
                        applyLiveCandle(chart, {
                            timestamp: k.t,
                            open: parseFloat(k.o),
                            high: parseFloat(k.h),
                            low: parseFloat(k.l),
                            close: parseFloat(k.c),
                            volume: parseFloat(k.v),
                            turnover: parseFloat(k.q || 0),
                        });
                    } catch (_) { /* ignore malformed tick */ }
                };
                liveSocket.onerror = () => {
                    if (liveSocket) {
                        try { liveSocket.close(); } catch (_) { /* ignore */ }
                    }
                };
                liveSocket.onclose = () => {
                    liveSocket = null;
                    if (liveEnabled && !livePollTimer) startLivePoll(chart, symbol, interval);
                };
            } catch (_) {
                startLivePoll(chart, symbol, interval);
            }

            if (chart.scrollToRealTime) chart.scrollToRealTime(300);
        }

        function toggleLive() {
            const chart = getChartApi(window.deusChart);
            if (!chart) return;
            if (liveEnabled) {
                stopLive();
                return;
            }
            startLive(chart, '${symbol}', currentInterval);
        }

        window.addEventListener('beforeunload', stopLive);

        function normalizeTs(ts) {
            if (ts == null) return null;
            const n = Number(ts);
            return n < 1e12 ? n * 1000 : n;
        }

        function resolveSwingTimestamps(klines, swing) {
            if (!swing || !klines.length) return null;

            const highTime = normalizeTs(swing.high_time);
            const lowTime = normalizeTs(swing.low_time);
            if (highTime && lowTime) {
                return { highTs: highTime, lowTs: lowTime, high: swing.high, low: swing.low };
            }

            let highIdx = 0;
            let lowIdx = klines.length - 1;
            let bestHighDiff = Infinity;
            let bestLowDiff = Infinity;

            klines.forEach((candle, idx) => {
                const highDiff = Math.abs(candle.high - swing.high);
                const lowDiff = Math.abs(candle.low - swing.low);
                if (highDiff < bestHighDiff) { bestHighDiff = highDiff; highIdx = idx; }
                if (lowDiff < bestLowDiff) { bestLowDiff = lowDiff; lowIdx = idx; }
            });

            if (highIdx === lowIdx && klines.length > 30) {
                highIdx = Math.floor(klines.length * 0.55);
                lowIdx = klines.length - 1;
            }

            return {
                highTs: klines[highIdx].timestamp,
                lowTs: klines[lowIdx].timestamp,
                high: swing.high,
                low: swing.low,
            };
        }

        function resolveDrawingPoints(drawing, klines, swing) {
            if (drawing.use_swing && swing) {
                const pts = resolveSwingTimestamps(klines, swing);
                if (!pts) return [];
                return [
                    { timestamp: pts.highTs, value: pts.high },
                    { timestamp: pts.lowTs, value: pts.low },
                ];
            }
            return (drawing.points || []).map((p) => ({
                timestamp: normalizeTs(p.timestamp ?? p.time),
                value: p.value != null ? parseFloat(p.value) : (p.price != null ? parseFloat(p.price) : undefined),
            })).filter((p) => p.value != null && !Number.isNaN(p.value));
        }

        function tryCreateOverlay(chartApi, config) {
            try {
                const id = chartApi.createOverlay(config);
                return id != null && id !== '';
            } catch (err) {
                console.warn('createOverlay failed:', config.name, err);
                return false;
            }
        }

        function drawHorizontalLevel(chartApi, { price, title, color, dashed, size }) {
            if (price == null || Number.isNaN(price)) return false;
            const cfg = {
                name: 'horizontalStraightLine',
                lock: true,
                visible: true,
                needDefaultYAxisFigure: true,
                needDefaultPointFigure: false,
                extendData: title || '',
                points: [{ value: price }],
                styles: {
                    line: {
                        color: color || '#2962ff',
                        size: size || 1,
                        style: dashed ? 'dashed' : 'solid',
                        dashedValue: [8, 5],
                    },
                    text: { color: '#ffffff', size: 12, backgroundColor: 'rgba(30, 34, 45, 0.94)' },
                },
            };
            if (tryCreateOverlay(chartApi, cfg)) return true;
            return tryCreateOverlay(chartApi, { ...cfg, name: 'priceLine' });
        }

        function drawFibRowsAsLines(chartApi, fibRows) {
            let drawn = 0;
            fibRows.forEach((row) => {
                const isKey = Math.abs(row.ratio - 0.618) < 0.001 || row.ratio === 0 || row.ratio === 1;
                if (drawHorizontalLevel(chartApi, {
                    price: row.price,
                    title: row.label,
                    color: row.color,
                    dashed: false,
                    size: isKey ? 1 : 1,
                })) drawn += 1;
            });
            return drawn > 0;
        }

        function createNativeDrawing(chartApi, drawing, klines, swing) {
            const tool = normalizeToolName(drawing.tool || drawing.name);
            if (!tool || tool === 'fibonacciSegment') return false;

            if (tool === 'horizontalStraightLine' || tool === 'priceLine') {
                const pricePoint = (drawing.points || [])[0];
                const price = pricePoint ? parseFloat(pricePoint.price ?? pricePoint.value) : null;
                const isSr = /resist|support/i.test(drawing.title || '');
                return drawHorizontalLevel(chartApi, {
                    price,
                    title: drawing.title || drawing.label || '',
                    color: drawing.color || (isSr ? '#f23645' : '#2962ff'),
                    dashed: isSr,
                    size: 1,
                });
            }

            let points = resolveDrawingPoints(drawing, klines, swing);

            if (tool === 'fibonacciExtension' && points.length < 3 && swing) {
                const pts = resolveSwingTimestamps(klines, swing);
                if (pts) {
                    points = [
                        { timestamp: pts.lowTs, value: pts.low },
                        { timestamp: pts.highTs, value: pts.high },
                        { timestamp: klines[klines.length - 1].timestamp, value: klines[klines.length - 1].close },
                    ];
                }
            }

            if (points.length < 2) return false;

            if (!points[0].timestamp || !points[1].timestamp) {
                const pts = swing ? resolveSwingTimestamps(klines, swing) : null;
                if (!pts) return false;
                points = [
                    { timestamp: pts.highTs, value: points[0].value ?? pts.high },
                    { timestamp: pts.lowTs, value: points[1].value ?? pts.low },
                ];
            }

            return tryCreateOverlay(chartApi, {
                name: tool,
                lock: true,
                visible: true,
                needDefaultYAxisFigure: true,
                needDefaultPointFigure: true,
                extendData: drawing.title || drawing.label || tool,
                points,
                styles: {
                    line: { color: drawing.color || '#2962ff', size: 1, style: 'solid' },
                    text: { color: '#ffffff', size: 12, backgroundColor: 'rgba(30, 34, 45, 0.94)' },
                },
            });
        }

        function drawAnalysis(chart, klines) {
            if (!getChartApi(chart)) return false;

            const { drawings, fibRows, srLines } = ANALYSIS;

            if (fibRows.length) drawFibRowsAsLines(chart, fibRows);

            (drawings || []).forEach((drawing) => {
                try { createNativeDrawing(chart, drawing, klines, ANALYSIS.swing); }
                catch (err) { console.warn('Overlay failed:', drawing, err); }
            });

            const drawnPrices = new Set();
            (drawings || []).forEach((drawing) => {
                const tool = normalizeToolName(drawing.tool || drawing.name);
                if (tool !== 'horizontalStraightLine' && tool !== 'priceLine') return;
                const pricePoint = (drawing.points || [])[0];
                const price = pricePoint ? parseFloat(pricePoint.price ?? pricePoint.value) : null;
                if (price != null && !Number.isNaN(price)) drawnPrices.add(price);
            });

            (srLines || []).forEach((line) => {
                const price = parseFloat(line.price);
                if (price == null || Number.isNaN(price) || drawnPrices.has(price)) return;
                drawHorizontalLevel(chart, {
                    price,
                    title: line.title || 'Level',
                    color: line.color,
                    dashed: true,
                    size: 1,
                });
            });

            syncHtmlOverlays(chart, klines);
            return true;
        }

        function waitForDraw(chart, attempt) {
            if (drawAnalysis(chart, currentKlines)) {
                bindOverlayRefresh(chart);
                bindChartResize(chart);
                return;
            }
            if (attempt >= 25) {
                syncHtmlOverlays(chart, currentKlines);
                bindOverlayRefresh(chart);
                bindChartResize(chart);
                return;
            }
            setTimeout(() => waitForDraw(chart, attempt + 1), 150);
        }

        function bindDrawBar() {
            const bar = document.getElementById('deus-draw-bar');
            if (!bar) return;
            bar.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-tool]');
                if (!btn || !window.deusChart) return;
                try { window.deusChart.createOverlay(btn.dataset.tool); } catch (err) { console.warn(err); }
            });
        }

        function setActiveTimeframe(interval) {
            document.querySelectorAll('#tb-timeframes .tf-btn').forEach((btn) => {
                btn.classList.toggle('active', btn.dataset.interval === interval);
            });
        }

        async function reloadChartData(interval) {
            const symbol = '${symbol}';
            const loader = document.getElementById('loading');
            const chart = getChartApi(window.deusChart);
            if (!chart) return;

            const wasLive = liveEnabled;
            stopLive();

            currentInterval = interval;
            setActiveTimeframe(interval);

            if (loader) {
                loader.style.display = 'flex';
                loader.innerHTML = '<div class="spinner"></div><span>Loading ' + interval + ' data...</span>';
            }

            try {
                const datafeed = new BinanceDatafeed();
                const klines = await datafeed.getHistoryKLineData(symbol, interval);
                if (!klines.length) throw new Error('No market data for ' + symbol + ' (' + interval + ')');

                if (typeof chart.removeOverlay === 'function') {
                    try { chart.removeOverlay(); } catch (_) { /* ignore */ }
                }
                const overlay = document.getElementById('line-overlay');
                if (overlay) overlay.innerHTML = '';

                chart.applyNewData(klines);
                currentKlines = klines.slice();
                window.deusKlines = currentKlines;
                if (loader) loader.style.display = 'none';
                setTimeout(() => waitForDraw(chart, 0), 120);
                if (wasLive) startLive(chart, symbol, interval);
            } catch (err) {
                if (loader) {
                    loader.style.display = 'flex';
                    loader.innerHTML = '<div style="color:#f23645; text-align:center;"><b>Load Error:</b><br/>' + err.message + '</div>';
                }
            }
        }

        function bindTimeframes() {
            const bar = document.getElementById('tb-timeframes');
            if (!bar) return;
            bar.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-interval]');
                if (!btn || btn.classList.contains('active')) return;
                reloadChartData(btn.dataset.interval);
            });
        }

        function bindToolbar() {
            const bar = document.getElementById('deus-chart-toolbar');
            if (!bar) return;
            bar.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-action]');
                if (!btn) return;
                const action = btn.dataset.action;
                const wrap = document.getElementById('chart-wrapper');
                if (action === 'fullscreen') {
                    const target = wrap || document.documentElement;
                    if (!document.fullscreenElement) {
                        if (target.requestFullscreen) target.requestFullscreen();
                        else if (target.webkitRequestFullscreen) target.webkitRequestFullscreen();
                    } else if (document.exitFullscreen) document.exitFullscreen();
                    return;
                }
                if (action === 'live') {
                    toggleLive();
                    return;
                }
                const chart = getChartApi(window.deusChart);
                if (!chart) return;
                const el = document.getElementById('chart-container');
                const rect = el ? el.getBoundingClientRect() : null;
                const coord = rect ? { x: rect.width / 2, y: rect.height / 2 } : { x: 120, y: 120 };
                if (action === 'zoom-in' && chart.zoomAtCoordinate) chart.zoomAtCoordinate(1.2, coord, 200);
                if (action === 'zoom-out' && chart.zoomAtCoordinate) chart.zoomAtCoordinate(0.82, coord, 200);
                if (action === 'reset') {
                    if (chart.scrollToRealTime) chart.scrollToRealTime(300);
                    else if (chart.resize) chart.resize();
                }
            });
        }

        async function loadChart() {
            try {
                const symbol = '${symbol}';
                const datafeed = new BinanceDatafeed();
                const klines = await datafeed.getHistoryKLineData(symbol, currentInterval);
                if (!klines.length) throw new Error('No market data for ' + symbol);

                document.getElementById('loading').style.display = 'none';

                const chart = klinecharts.init('chart-container');
                window.deusChart = chart;
                window.tvWidget = chart;
                chart.setStyles(TV_STYLES);
                chart.applyNewData(klines);
                currentKlines = klines.slice();
                window.deusKlines = currentKlines;

                bindToolbar();
                bindTimeframes();
                bindDrawBar();
                setActiveTimeframe(currentInterval);
                updateLiveButton();
                setTimeout(() => waitForDraw(chart, 0), 120);
            } catch(e) {
                const loader = document.getElementById('loading');
                loader.style.display = 'flex';
                loader.innerHTML = '<div style="color:#f23645; text-align:center;"><b>Engine Error:</b><br/>' + e.message + '</div>';
            }
        }
        loadChart();
    </script>
</body>
</html>`;
}

