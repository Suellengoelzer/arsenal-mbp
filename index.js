import { Client } from '@notionhq/client';
import { NotionToMarkdown } from 'notion-to-md';
import fs from 'fs';

const notion = new Client({
  auth: process.env.NOTION_TOKEN,
});

const n2m = new NotionToMarkdown({ notionClient: notion });

const PAGE_ID = process.env.NOTION_PAGE_ID;

async function main() {
  try {
    const mdBlocks = await n2m.pageToMarkdown(PAGE_ID);
    const mdString = n2m.toMarkdownString(mdBlocks);
    fs.writeFileSync('index.md', mdString.parent, 'utf8');
    console.log('Arquivo index.md gerado com sucesso!');
  } catch (error) {
    console.error('Erro ao gerar o Markdown:', error);
    process.exit(1);
  }
}

main();
