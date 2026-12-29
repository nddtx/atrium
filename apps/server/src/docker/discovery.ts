import type { DockerContainer } from '@atrium/shared';
import { Agent, request } from 'undici';

interface ContainerInfo {
  Id: string;
  Names: string[];
  Image: string;
  State: string;
  Labels: Record<string, string>;
  Ports: { PrivatePort: number; PublicPort?: number; Type: string }[];
}

/** Proposes a service from the `atrium.*` labels of a container, or else from its name and ports. */
export function suggestService(
  container: ContainerInfo,
  hostname: string,
): DockerContainer['suggestion'] {
  const label = (key: string) => container.Labels[`atrium.${key}`] ?? '';
  const name = container.Names[0]?.replace(/^\//, '') ?? container.Id.slice(0, 12);
  const port = container.Ports.filter((entry) => entry.Type === 'tcp' && entry.PublicPort)
    .map((entry) => entry.PublicPort)
    .sort((a, b) => Number(a) - Number(b))[0];
  const image = container.Image.split('/').at(-1)?.split(/[:@]/)[0] ?? '';
  return {
    name: label('name') || name,
    url: label('url') || (port ? `http://${hostname}:${port}` : ''),
    icon: label('icon') || (/^[a-z0-9-]+$/.test(image) ? `di:${image}` : ''),
    group: label('group') || container.Labels['com.docker.compose.project'] || '',
    description: label('description'),
  };
}

/** Reads the container list. This is the only Docker request that Atrium makes. */
export class DockerDiscovery {
  readonly #agent: Agent;
  readonly #origin: string;

  /** `address` is the path of a socket, or `tcp://host:port` for a socket proxy. */
  constructor(address: string) {
    const remote = /^(?:tcp|http):\/\/(.+)$/.exec(address)?.[1];
    this.#origin = `http://${remote ?? 'docker'}`;
    this.#agent = new Agent({
      connect: { timeout: 5000, ...(!remote && { socketPath: address }) },
    });
  }

  async list(hostname: string): Promise<Omit<DockerContainer, 'alreadyAdded'>[]> {
    const response = await request(`${this.#origin}/containers/json?all=true`, {
      dispatcher: this.#agent,
    });
    if (response.statusCode !== 200) {
      throw new Error(`Docker answered with HTTP ${response.statusCode}`);
    }
    const containers = (await response.body.json()) as ContainerInfo[];
    return containers
      .filter((container) => container.Labels['atrium.ignore'] !== 'true')
      .map((container) => ({
        id: container.Id.slice(0, 12),
        name: container.Names[0]?.replace(/^\//, '') ?? container.Id.slice(0, 12),
        image: container.Image,
        state: container.State,
        suggestion: suggestService(container, hostname),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
}
