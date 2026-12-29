import "server-only";

const THIS_MACHINE = ["localhost", "127.0.0.1", "[::1]"];

/**
 * How to reach a database. Anything beyond this machine is encrypted and has its certificate checked, whatever the
 * address says: pg would otherwise send everything in the clear. `ca` is the certificate that signed the database's.
 */
export function connectionOptions(url: string, ca?: string) {
  const address = URL.parse(url);
  if (!address || THIS_MACHINE.includes(address.hostname)) return { connectionString: url };
  // pg lets ssl settings inside the address silently replace the ones below.
  for (const name of [...address.searchParams.keys()]) if (name.startsWith("ssl")) address.searchParams.delete(name);
  return { connectionString: address.href, ssl: { rejectUnauthorized: true, ca: ca?.replaceAll("\\n", "\n") } };
}
