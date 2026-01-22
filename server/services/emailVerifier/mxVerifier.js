/**
 * LAYER 2: MX RECORD VERIFICATION
 * 
 * Verifies that a domain has mail servers configured.
 * Returns the list of mail servers sorted by priority.
 */

import dns from 'dns';
import { promisify } from 'util';

const resolveMx = promisify(dns.resolveMx);

/**
 * Get MX records for a domain
 */
export async function getMXRecords(domain) {
    try {
        const records = await resolveMx(domain);

        if (!records || records.length === 0) {
            return { hasMX: false, servers: [] };
        }

        // Sort by priority (lower number = higher priority)
        const sorted = records.sort((a, b) => a.priority - b.priority);

        const servers = sorted.map(r => ({
            host: r.exchange,
            priority: r.priority,
        }));

        return {
            hasMX: true,
            servers,
            primaryServer: servers[0].host,
        };
    } catch (err) {
        if (err.code === 'ENODATA' || err.code === 'ENOTFOUND') {
            return { hasMX: false, servers: [], error: 'No MX records found' };
        }
        throw err;
    }
}

/**
 * Verify MX records exist for domain
 */
export async function verifyMX(domain) {
    const result = await getMXRecords(domain);

    if (!result.hasMX) {
        return {
            valid: false,
            hasMX: false,
            servers: [],
            error: 'Domain has no mail servers configured',
        };
    }

    // Extract just the hostnames
    const serverHosts = result.servers.map(s => s.host);

    return {
        valid: true,
        hasMX: true,
        servers: serverHosts,
        primaryServer: result.primaryServer,
        totalServers: serverHosts.length,
    };
}

/**
 * Detect email provider from MX records
 */
export function detectEmailProvider(servers) {
    const serverStr = servers.join(' ').toLowerCase();

    if (serverStr.includes('google') || serverStr.includes('gmail')) {
        return { provider: 'google', type: 'workspace' };
    }
    if (serverStr.includes('outlook') || serverStr.includes('microsoft')) {
        return { provider: 'microsoft', type: 'office365' };
    }
    if (serverStr.includes('zoho')) {
        return { provider: 'zoho', type: 'business' };
    }
    if (serverStr.includes('protonmail')) {
        return { provider: 'protonmail', type: 'secure' };
    }
    if (serverStr.includes('mimecast')) {
        return { provider: 'mimecast', type: 'security-gateway' };
    }
    if (serverStr.includes('barracuda')) {
        return { provider: 'barracuda', type: 'security-gateway' };
    }

    return { provider: 'custom', type: 'self-hosted' };
}

export default { getMXRecords, verifyMX, detectEmailProvider };
