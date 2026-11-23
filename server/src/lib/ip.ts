/** "::ffff:192.168.1.20" (adresse IPv4 écrite en IPv6) → "192.168.1.20". */
export const cleanIp = (ip: string | undefined | null) => (ip ? ip.replace(/^::ffff:/, '') : null);
