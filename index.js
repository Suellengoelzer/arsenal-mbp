import { Client } from '@notionhq/client';
import { NotionToMarkdown } from 'notion-to-md';
import fs from 'fs';

const notion = new Client({ auth: process.env.NOTION_TOKEN });
const n2m = new NotionToMarkdown({ notionClient: notion });

const ARSENAL_PAGE_ID = process.env.NOTION_PAGE_ID;
const EXCLUDED = ['banco de temas'];

function shouldExclude(title) {
  return EXCLUDED.some(ex => title.toLowerCase().includes(ex));
}

async function getAllBlocks(blockId) {
  const blocks = [];
  let cursor;
  do {
    const response = await notion.blocks.children.list({
      block_id: blockId,
      start_cursor: cursor,
    });
    blocks.push(...response.results);
    cursor = response.has_more ? response.next_cursor : undefined;
  } while (cursor);
  return blocks;
}

async function exportPage(pageId) {
  const mdBlocks = await n2m.pageToMarkdown(pageId);
  return n2m.toMarkdownString(mdBlocks).parent || '';
}

async function queryDatabase(databaseId) {
  const token = process.env.NOTION_TOKEN;
  const allPages = [];
  let startCursor;
  do {
    const body = startCursor ? { start_cursor: startCursor } : {};
    const response = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    allPages.push(...(data.results || []));
    startCursor = data.has_more ? data.next_cursor : undefined;
  } while (startCursor);
  return allPages;
}

function getPageTitle(page) {
  const titleProp = Object.values(page.properties).find(p => p.type === 'title');
  return titleProp?.title?.map(t => t.plain_text).join('') || 'Sem título';
}

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function main() {
  try {
    let fullContent = '';

    console.log('Exportando página principal...');
    fullContent += await exportPage(ARSENAL_PAGE_ID);

    console.log('Buscando subpáginas e galerias...');
    const blocks = await getAllBlocks(ARSENAL_PAGE_ID);

    for (const block of blocks) {
      if (block.type === 'child_page') {
        const title = block.child_page.title;
        if (shouldExclude(title)) {
          console.log(`Pulando: ${title}`);
          continue;
        }
        console.log(`Exportando página: ${title}`);
        const content = await exportPage(block.id);
        fullContent += `\n\n---\n\n## ${title}\n\n${content}`;
        await sleep(300);

      } else if (block.type === 'child_database') {
        const title = block.child_database.title;
        if (shouldExclude(title)) {
          console.log(`Pulando galeria: ${title}`);
          continue;
        }
        console.log(`Exportando galeria: ${title}`);
        const pages = await queryDatabase(block.id);

        if (pages.length > 0) {
          fullContent += `\n\n---\n\n## ${title}\n\n`;
          for (const page of pages) {
            const pageTitle = getPageTitle(page);
            console.log(`  - Card: ${pageTitle}`);
            const content = await exportPage(page.id);
            fullContent += `\n\n### ${pageTitle}\n\n${content}`;
            await sleep(300);
          }
        }
      }
    }

    fs.writeFileSync('index.md', fullContent, 'utf8');
    console.log('\nArquivo index.md gerado com sucesso!');
  } catch (error) {
    console.error('Erro:', error.message);
    process.exit(1);
  }
}

main();
