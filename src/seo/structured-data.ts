/** Builds the schema.org data (JSON-LD) that search engines read from each page. */

type Data = Record<string, unknown>;

const day = (date: Date) => date.toISOString().slice(0, 10);

/** Escapes "<" so the JSON cannot close its script element. */
export function serialiseJsonLd(data: Data): string {
  return JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c');
}

/** The site's author. The shared @id tells crawlers that every page means the same person. */
export function siteAuthor(name: string, site: URL): Data {
  const about = new URL('/about/', site).href;
  return { '@type': 'Person', '@id': `${about}#person`, name, url: about };
}

export function publicationDates(dates: { publishedDate?: Date; updatedDate?: Date }): Data {
  return {
    ...(dates.publishedDate && { datePublished: day(dates.publishedDate) }),
    ...(dates.updatedDate && { dateModified: day(dates.updatedDate) }),
  };
}

export function blogPosting(post: {
  title: string;
  description: string;
  url: URL;
  image: URL;
  author: Data;
  publishedDate?: Date;
  updatedDate?: Date;
}): Data {
  return {
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.description,
    url: post.url.href,
    mainEntityOfPage: post.url.href,
    image: post.image.href,
    author: post.author,
    ...publicationDates(post),
  };
}
