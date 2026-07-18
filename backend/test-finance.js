const https = require('https');

const options = {
  hostname: 'query1.finance.yahoo.com',
  path: '/v8/finance/chart/BTC-USD?interval=1d&range=1mo',
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
  }
};

https.get(options, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
        try {
            const parsed = JSON.parse(data);
            const result = parsed.chart.result[0];
            const closePrices = result.indicators.quote[0].close;
            console.log("Success! Latest Price:", closePrices[closePrices.length-1]);
        } catch (e) {
            console.error(e, data.substring(0, 100));
        }
    });
}).on('error', err => console.error(err));
