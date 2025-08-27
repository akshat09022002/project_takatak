import puppeteer from "puppeteer";
import OpenAI from "openai";
import dotenv from "dotenv";
import { Stream } from "openai/streaming";
import { ChatCompletionChunk } from "openai/resources";
import { APIPromise } from "openai/core";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";
import { html as beautify } from "js-beautify";
import { askQuery, embed } from "./embedding";

dotenv.config();

const openai = new OpenAI({
  baseURL: "https://api.deepseek.com",
  apiKey: process.env.DEEPSEEK_API_KEY,
});

const searchUrl = "https://www.zoho.com";
const internalLink = "/";

const getLinks= async(url:string,link:string | '/')=>{
  const browser = await puppeteer.launch();
  const page = await browser.newPage();

  await page.goto(url + link, {
    waitUntil: "networkidle2",
  });

  const links = await page.evaluate(() => {
    const allLinks = Array.from(document.querySelectorAll("a"));
    const internalLinks: string[] = [];
    const externalLinks: string[] = [];
    
    
  });
}
const getContent = async (url: string, link: string | "/") => {
  console.log(`scraping ${url + link}...`);
  const browser = await puppeteer.launch();
  const page = await browser.newPage();

  await page.goto(url + link, {
    waitUntil: "networkidle2",
  });
  const content = await page.content();

  const links = await page.evaluate(() => {
    const allLinks = Array.from(document.querySelectorAll("a"));
    const internalLinks: string[] = [];
    const externalLinks: string[] = [];

    allLinks.forEach((link) => {
      const href = link.getAttribute("href");
      if (href) {
        if (href.startsWith("/")) {
          internalLinks.push(href);
        } else if (href.startsWith(window.location.origin)) {
          const path = href.replace(window.location.origin, "");
          internalLinks.push(path);
        } else if (href.startsWith("http")) {
          externalLinks.push(href);
        }
      }
    });

    // Remove duplicates
    return {
      internalLinks: [...new Set(internalLinks)],
      externalLinks: [...new Set(externalLinks)],
    };
  });

  const formattedHTML = beautify(content, {
    indent_size: 2,
    preserve_newlines: true,
    max_preserve_newlines: 2,
    wrap_attributes: "auto",
    extra_liners: ["head", "body", "/html"],
  });

  const visibleText = await page.evaluate(() =>
    document?.body?.innerText?.trim()
  );

  await browser.close();

  return { formattedHTML, visibleText, links };
};

const chunkContent = async (
  url: string,
  link: string | "/",
  data: {
    formattedHTML: string;
    visibleText: string | undefined;
    links: { internalLinks: string[]; externalLinks: string[] };
  }
) => {
  console.log("chunking...");
  console.log(data.links);
  const lines = data.visibleText?.split("\n").filter(Boolean);
  const words = lines?.map((line) => line.split(/\s+/).filter(Boolean)).flat();
  // console.log(words?.length);
  const totalWords = words?.length;
  let targetChunkSize: number;

  if (!totalWords) {
    throw Error("no words found");
  }
  if (totalWords < 500) {
    targetChunkSize = Math.min(100, Math.ceil(totalWords / 2));
  } else if (totalWords < 2000) {
    targetChunkSize = Math.min(150, Math.ceil(totalWords / 5));
  } else {
    targetChunkSize = Math.min(200, Math.ceil(totalWords / 10));
  }

  const charsPerWord = data.formattedHTML.length / totalWords;
  let chunkSize = Math.min(5000, targetChunkSize * charsPerWord);
  chunkSize = Math.max(1000, chunkSize);
  let chunkOverlap = Math.max(200, chunkSize * 0.2);

  const splitter = RecursiveCharacterTextSplitter.fromLanguage("html", {
    chunkSize: Math.round(chunkSize),
    chunkOverlap: Math.round(chunkOverlap),
  });

  const baseMetadata = {
    url: url,
    route: link,
    internalLinks: data.links.internalLinks,
    externalLinks: data.links.externalLinks,
  };
  const output = await splitter.createDocuments(
    [data.formattedHTML],
    [baseMetadata]
  );
  return output;
};

const executeFetchingAndChunkingAndEmbedding = async () => {
  const output = await getContent(searchUrl, internalLink).then((data) => {
    return chunkContent(searchUrl, internalLink, data);
  });

  embed(searchUrl, output);
};

// executeFetchingAndChunkingAndEmbedding();
askQuery("https://www.zoho.com", ["why is zoho so good?"]);
