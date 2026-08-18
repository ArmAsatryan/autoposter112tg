export type PostSource = "website" | "linkedin" | "highlight";

export type Candidate = {
  id: string;
  source: PostSource;
  title: string;
  summary: string;
  url: string;
  imageUrl?: string;
  publishedAt?: Date;
};
