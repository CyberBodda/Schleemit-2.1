import { prisma } from '../src/db.ts'

const HOUR = 60 * 60 * 1000

const communities = [
  { name: 'reactjs', description: 'Components, hooks and everything React.' },
  { name: 'typescript', description: 'Types, generics and the compiler that argues back.' },
  { name: 'webdev', description: 'General web development: show off, ask, share.' },
  { name: 'tailwindcss', description: 'Utility-first CSS tips, tricks and design tokens.' },
]

// The same posts as MOCK_POSTS in the frontend
const posts = [
  {
    id: 'seed-post-1',
    community: 'reactjs',
    author: 'dev_alex',
    title: 'What are your favorite patterns for managing complex form state in 2026?',
    body: 'Curious how everyone is handling multi-step forms with async validation lately.',
    hoursAgo: 4,
  },
  {
    id: 'seed-post-2',
    community: 'typescript',
    author: 'type_wizard',
    title: 'Satisfies operator vs explicit type annotations: when do you use each?',
    body: null,
    hoursAgo: 7,
  },
  {
    id: 'seed-post-3',
    community: 'webdev',
    author: 'minimal_ui',
    title: 'Showoff Saturday: I built a zero-dependency markdown editor in 300 lines',
    body: 'Built with vanilla TypeScript and a small AST parser. Happy to share how undo/redo history works.',
    hoursAgo: 1,
  },
  {
    id: 'seed-post-4',
    community: 'tailwindcss',
    author: 'css_craft',
    title: 'Cleanest way to handle dark mode tokens without duplicating utility classes?',
    body: null,
    hoursAgo: 9,
  },
]

async function main() {
  for (const { name, description } of communities) {
    await prisma.community.upsert({ where: { name }, update: { description }, create: { name, description } })
  }

  for (const { id, community, author, title, body, hoursAgo } of posts) {
    await prisma.post.upsert({
      where: { id },
      update: {},
      create: {
        id,
        title,
        body,
        createdAt: new Date(Date.now() - hoursAgo * HOUR),
        // Find the author by username, or create them if they don't exist yet
        author: {
          connectOrCreate: { where: { username: author }, create: { username: author } },
        },
        community: { connect: { name: community } },
      },
    })
  }

  console.log(
    `Database has ${await prisma.user.count()} users, ` +
      `${await prisma.community.count()} communities, ${await prisma.post.count()} posts`,
  )
}

try {
  await main()
} finally {
  await prisma.$disconnect()
}
