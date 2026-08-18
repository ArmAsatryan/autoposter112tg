import { config } from "../config.js";
import type { Candidate } from "../types.js";

const HIGHLIGHTS: Omit<Candidate, "id" | "source">[] = [
  {
    title: "Infrastructure built for AI at scale",
    summary:
      "Firebird’s first AI factory in Armenia is live: 6,144 NVIDIA B200 GPUs across 15 MW, engineered for extreme power density, full redundancy, and continuous training and inference.",
    url: `${config.firebirdBaseUrl}/data-centers.html`,
    imageUrl: `${config.firebirdBaseUrl}/assets/dc-flagship-wide.jpg`,
  },
  {
    title: "From empty site to operational AI factory",
    summary:
      "DC-1 in Hrazdan opened on 8 August 2026 — the region’s largest NVIDIA DSX AI factory, delivered in just over six months and built to scale across emerging markets.",
    url: `${config.firebirdBaseUrl}/news-firebird-grand-opening.html`,
    imageUrl: `${config.firebirdBaseUrl}/assets/uploads/hyk-1643-jpg-1786184807869-1786547903963.jpg`,
  },
  {
    title: "NVIDIA and CoreWeave are backing the buildout",
    summary:
      "NVIDIA intends to invest in Firebird, following an earlier investment by CoreWeave. That capital is aimed at expanding trusted AI infrastructure across frontier markets.",
    url: `${config.firebirdBaseUrl}/news-firebird-grand-opening.html`,
    imageUrl: `${config.firebirdBaseUrl}/assets/dc-flagship-wide.jpg`,
  },
  {
    title: "A 2 GW global platform by 2028",
    summary:
      "Armenia is the flagship. Kazakhstan is already the second market, with 125 MW secured at Data Center Valley. Firebird’s pipeline targets about 2 GW of AI infrastructure by the end of 2028.",
    url: `${config.firebirdBaseUrl}/`,
    imageUrl: `${config.firebirdBaseUrl}/assets/mega-dc-1.jpg`,
  },
  {
    title: "Firebird Labs: AI access for 50,000 students",
    summary:
      "Firebird, OpenAI, and Armenia’s Ministry of Education are partnering to bring AI access to 50,000 students and launch Firebird Labs — a path from research to production on sovereign infrastructure.",
    url: `${config.firebirdBaseUrl}/news-openai.html`,
    imageUrl: `${config.firebirdBaseUrl}/assets/openai.jpg`,
  },
  {
    title: "Bare metal when you need control. Cloud when you need elasticity.",
    summary:
      "Request dedicated GPU servers for single-tenant performance, or join the Firebird Cloud waitlist for on-demand NVIDIA Blackwell compute without owning the racks.",
    url: `${config.firebirdBaseUrl}/firebird-cloud.html`,
    imageUrl: `${config.firebirdBaseUrl}/assets/dc-flagship-wide.jpg`,
  },
  {
    title: "Same vendors as the world’s largest AI deployments",
    summary:
      "Firebird sites deploy current-generation NVIDIA platforms — Blackwell today, Rubin next — on Dell infrastructure, with InfiniBand east-west and Ethernet north-south.",
    url: `${config.firebirdBaseUrl}/gpu-fleet.html`,
    imageUrl: `${config.firebirdBaseUrl}/assets/mega-dc-1.jpg`,
  },
];

export function loadHighlightForToday(now = new Date()): Candidate {
  const dayIndex = Math.floor(now.getTime() / 86_400_000);
  const highlight = HIGHLIGHTS[dayIndex % HIGHLIGHTS.length];

  return {
    id: `highlight:${dayIndex % HIGHLIGHTS.length}:${now.toISOString().slice(0, 10)}`,
    source: "highlight",
    ...highlight,
  };
}
