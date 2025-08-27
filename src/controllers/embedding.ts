import {
  EmbeddingsList,
  Pinecone,
  PineconeRecord,
} from "@pinecone-database/pinecone";
import { instanceOfSparseEmbedding } from "@pinecone-database/pinecone/dist/pinecone-generated-ts-fetch/inference";
import OpenAI from "openai";
import dotenv from "dotenv";
import { Stream } from "openai/streaming";
import { ChatCompletionChunk } from "openai/resources";
import { APIPromise } from "openai/core";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";
import { Document } from "@langchain/core/documents";
import { System_Prompt } from "../prompts/system";

dotenv.config();

if (!process.env.PINECONE_API_KEY)
  throw Error("Pinecone api key is not present");

const openai = new OpenAI({
  baseURL: "https://api.deepseek.com",
  apiKey: process.env.DEEPSEEK_API_KEY,
});

const pc = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY,
});

const indexName = "website-embeddings";
const model = "multilingual-e5-large";
const index = pc.index(indexName);

const createIndex = async () => {
  await pc.deleteIndex(indexName);
  await pc.createIndex({
    name: indexName,
    dimension: 1024,
    metric: "cosine",
    spec: {
      serverless: {
        cloud: "aws",
        region: "us-east-1",
      },
    },
  });
};

const embed = async (
  namespace: string,
  Documents: Document<Record<string, any>>[]
) => {
  console.log("embedding.....");
  const data = Documents.map((doc: any, i) => ({
    id: i.toString(),
    text: doc.pageContent,
    metadata: doc.metadata,
  }));

  const embeddings = await pc.inference.embed(
    model,
    data.map((d) => d.text),
    { inputType: "passage", truncate: "END" }
  );

  //@ts-ignore
  // console.log(embeddings.data);

  const vectors: PineconeRecord[] = data.map((d, i) => ({
    id: d.id,
    //@ts-ignore
    values: embeddings.data[i].values,
    metadata: {
      text: d.text,
      url: d.metadata.url,
      route: d.metadata.route,
    },
  }));
  // console.log(namespace);
  await index
    .namespace(namespace)
    .upsert(vectors)
    .then(async () => {
      const stats = await index.describeIndexStats();
      // console.log(stats);
    });
};

const askQuery = async (namespace: string, query: string[]) => {
  const embeddings = await pc.inference.embed(model, query, {
    inputType: "query",
  });

  // console.log('embeddings ',embeddings);

  const queryResponse = await index.namespace(namespace).query({
    topK: 3,
    //@ts-ignore
    vector: embeddings.data[0].values,
    includeValues: false,
    includeMetadata: true,
  });

  const matches = queryResponse.matches || [];

  // Format context from metadata
  const context = matches
    .map((match, index) => {
      const metadata = match.metadata || {};
      const text = metadata.text || "No text available";
      const extraFields = Object.entries(metadata)
        .filter(([key]) => key !== "text")
        .map(([key, value]) => `${key}: ${value}`)
        .join(", ");
      return `Result ${index + 1}:\nText: ${text}${
        extraFields ? `\nMetadata: ${extraFields}` : ""
      }`;
    })
    .join("\n\n");

  const userQuery = query.join(" ");

  const completion = await openai.chat.completions.create({
    messages: [
      {
        role: "system",
        content: System_Prompt,
      },
      {
        role: "user",
        content: `
          Query: ${userQuery}
          Results: ${context || "No results available"}
          `,
      },
    ],
    model: "deepseek-chat",
    stream: true,
    max_tokens: 8192,
  });

  for await (const chunk of completion) {
    const text = chunk.choices[0]?.delta?.content;
    if (text) process.stdout.write(text);
  }
};

// createIndex();
// embed();
// askQuery();

export { embed, createIndex, askQuery };
