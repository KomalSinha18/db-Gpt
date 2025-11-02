import { Pinecone } from "@pinecone-database/pinecone";

let pinecone: Pinecone | null = null;

export const getPineconeClient = async () => {
  if (!pinecone) {
    pinecone = new Pinecone({
      apiKey: process.env.PINECONE_API_KEY!,
    });
  }
  return pinecone;
};

export const getPineconeIndex = async () => {
  const client = await getPineconeClient();
  return client.index(process.env.PINECONE_INDEX_NAME!);
};

export interface SchemaEmbedding {
  id: string;
  values: number[];
  metadata: {
    table: string;
    schema_text: string;
    database: string;
  };
}
