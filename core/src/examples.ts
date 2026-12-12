// Patterns behind real incidents and advisories, shortened where noted.

export interface Example {
  id: string
  title: string
  source: string
  flags: string
  story: string
}

export const EXAMPLES: Example[] = [
  {
    id: 'words',
    title: 'Words separated by optional spaces',
    source: '^(\\w+\\s?)*$',
    flags: '',
    story: 'The textbook exponential case: a validation pattern for a list of words.',
  },
  {
    id: 'trim',
    title: 'Trailing whitespace',
    source: '\\s+$',
    flags: '',
    story: 'The shape that took Stack Overflow down in July 2016: a post with 20,000 spaces in a row.',
  },
  {
    id: 'email',
    title: 'An email validator from a regex library',
    source: '^([a-zA-Z0-9])(([\\-.]|[_]+)?([a-zA-Z0-9]+))*(@){1}[a-z0-9]+[.]{1}(([a-z]{2,3})|([a-z]{2,3}[.]{1}[a-z]{2,3}))$',
    flags: '',
    story: 'Copied widely from a public regex library; OWASP lists it as a ReDoS example.',
  },
  {
    id: 'waf',
    title: 'A firewall rule, shortened',
    source: '.*.*=.*',
    flags: '',
    story: 'The core of the rule behind Cloudflare\'s 2 July 2019 outage, which pinned CPUs worldwide.',
  },
  {
    id: 'date',
    title: 'A date, safely',
    source: '^\\d{4}-\\d{2}-\\d{2}$',
    flags: '',
    story: 'A safe pattern for comparison: each character has one place to go.',
  },
]
