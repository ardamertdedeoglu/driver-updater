"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NvidiaScraper = void 0;
const axios_1 = __importDefault(require("axios"));
const cheerio = __importStar(require("cheerio"));
const constants_1 = require("../../shared/constants");
class NvidiaScraper {
    baseHeaders = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    };
    /**
     * Get latest GeForce driver for Windows
     */
    async getLatestGeForceDriver(osId = '57') {
        try {
            // NVIDIA API parameters for GeForce drivers
            const params = new URLSearchParams({
                psid: '120', // GeForce RTX 40 Series (general)
                pfid: '933', // Generic GeForce
                osid: osId, // 57 = Windows 10 64-bit, 135 = Windows 11
                lid: '1', // English
                whql: '1', // WHQL certified only
                ctk: '0',
            });
            const response = await axios_1.default.get(`${constants_1.NVIDIA_API.processDriver}?${params}`, { headers: this.baseHeaders, timeout: 30000 });
            // Response contains redirect URL to driver details page
            const driverPageUrl = response.data;
            if (typeof driverPageUrl === 'string' && driverPageUrl.includes('driverResults')) {
                return await this.parseDriverPage(driverPageUrl);
            }
            return null;
        }
        catch (error) {
            console.error('NVIDIA scraper error:', error);
            return null;
        }
    }
    /**
     * Parse driver details page
     */
    async parseDriverPage(url) {
        try {
            const fullUrl = url.startsWith('http') ? url : `https://www.nvidia.com${url}`;
            const response = await axios_1.default.get(fullUrl, {
                headers: this.baseHeaders,
                timeout: 30000,
            });
            const $ = cheerio.load(response.data);
            // Extract driver info from page
            const version = $('#tdVersion').text().trim() ||
                $('td:contains("Version:")').next().text().trim();
            const releaseDate = $('#tdReleaseDate').text().trim() ||
                $('td:contains("Release Date:")').next().text().trim();
            const downloadButton = $('#lnkDwnldBtn').attr('href') ||
                $('a[id*="download"]').first().attr('href');
            const fileSize = $('#tdFileSize').text().trim() ||
                $('td:contains("File Size:")').next().text().trim();
            if (!version || !downloadButton) {
                return null;
            }
            return {
                deviceName: 'NVIDIA GeForce Driver',
                deviceId: 'GEFORCE_GENERIC',
                version: version,
                releaseDate: this.parseDate(releaseDate),
                downloadUrl: downloadButton.startsWith('http')
                    ? downloadButton
                    : `https://www.nvidia.com${downloadButton}`,
                fileSize: this.parseFileSize(fileSize),
                supportedOs: ['Windows 10', 'Windows 11'],
                isWhql: true,
            };
        }
        catch (error) {
            console.error('Failed to parse NVIDIA driver page:', error);
            return null;
        }
    }
    /**
     * Get driver for specific GPU by product ID
     */
    async getDriverForProduct(productSeriesId, productId, osId = '57') {
        try {
            const params = new URLSearchParams({
                psid: productSeriesId,
                pfid: productId,
                osid: osId,
                lid: '1',
                whql: '1',
                ctk: '0',
            });
            const response = await axios_1.default.get(`${constants_1.NVIDIA_API.processDriver}?${params}`, { headers: this.baseHeaders, timeout: 30000 });
            const driverPageUrl = response.data;
            if (typeof driverPageUrl === 'string' && driverPageUrl.includes('driverResults')) {
                return await this.parseDriverPage(driverPageUrl);
            }
            return null;
        }
        catch (error) {
            console.error('NVIDIA product driver scrape error:', error);
            return null;
        }
    }
    /**
     * Get available product series from NVIDIA API
     */
    async getProductSeries(typeId = '1') {
        try {
            const response = await axios_1.default.get(`${constants_1.NVIDIA_API.lookupValues}?TypeID=2&ParentID=${typeId}`, { headers: this.baseHeaders, timeout: 30000 });
            const $ = cheerio.load(response.data, { xmlMode: true });
            const products = [];
            $('LookupValue').each((_, elem) => {
                const id = $(elem).find('Value').text();
                const name = $(elem).find('Name').text();
                if (id && name) {
                    products.push({ id, name });
                }
            });
            return products;
        }
        catch (error) {
            console.error('Failed to get NVIDIA product series:', error);
            return [];
        }
    }
    /**
     * Map GPU device ID to NVIDIA product ID
     */
    mapDeviceIdToProductId(deviceId) {
        // Common NVIDIA GPU mappings (Device ID -> Product Series ID, Product Family ID)
        const mappings = {
            // RTX 40 Series
            '2684': { psid: '120', pfid: '953' }, // RTX 4090
            '2704': { psid: '120', pfid: '954' }, // RTX 4080
            '2782': { psid: '120', pfid: '955' }, // RTX 4070 Ti
            '2786': { psid: '120', pfid: '967' }, // RTX 4070
            // RTX 30 Series
            '2204': { psid: '119', pfid: '919' }, // RTX 3090
            '2206': { psid: '119', pfid: '917' }, // RTX 3080
            '2484': { psid: '119', pfid: '918' }, // RTX 3070
            '2503': { psid: '119', pfid: '932' }, // RTX 3060 Ti
            '2504': { psid: '119', pfid: '921' }, // RTX 3060
            // RTX 20 Series
            '1E04': { psid: '110', pfid: '853' }, // RTX 2080 Ti
            '1E07': { psid: '110', pfid: '852' }, // RTX 2080
            '1F02': { psid: '110', pfid: '862' }, // RTX 2070
            '1F08': { psid: '110', pfid: '871' }, // RTX 2060
            // GTX 16 Series
            '2182': { psid: '115', pfid: '904' }, // GTX 1660 Super
            '2184': { psid: '115', pfid: '898' }, // GTX 1660 Ti
            '2191': { psid: '115', pfid: '906' }, // GTX 1650 Super
            // GTX 10 Series
            '1B80': { psid: '107', pfid: '815' }, // GTX 1080
            '1B81': { psid: '107', pfid: '816' }, // GTX 1070
            '1C03': { psid: '107', pfid: '817' }, // GTX 1060
            '1C81': { psid: '107', pfid: '846' }, // GTX 1050 Ti
        };
        return mappings[deviceId.toUpperCase()] || null;
    }
    /**
     * Parse date string to ISO format
     */
    parseDate(dateStr) {
        if (!dateStr)
            return new Date().toISOString().split('T')[0];
        try {
            // Handle formats like "12.05.2024" or "December 5, 2024"
            const date = new Date(dateStr);
            if (!isNaN(date.getTime())) {
                return date.toISOString().split('T')[0];
            }
        }
        catch { }
        return new Date().toISOString().split('T')[0];
    }
    /**
     * Parse file size string to bytes
     */
    parseFileSize(sizeStr) {
        if (!sizeStr)
            return 0;
        const match = sizeStr.match(/([\d.]+)\s*(MB|GB|KB)/i);
        if (match) {
            const value = parseFloat(match[1]);
            const unit = match[2].toUpperCase();
            switch (unit) {
                case 'KB': return Math.round(value * 1024);
                case 'MB': return Math.round(value * 1024 * 1024);
                case 'GB': return Math.round(value * 1024 * 1024 * 1024);
            }
        }
        return 0;
    }
}
exports.NvidiaScraper = NvidiaScraper;
