export interface Definition {
  name: string;
  meaning: string;
  example: string;
}

const entries: [string, string, string][] = [
  ['Request|requests', 'A message asking a server to do something.', 'You tap a post. Your phone asks for its text and photos.'],
  ['Response|responses', 'The answer a server sends back.', 'Your phone gets the post you asked for.'],
  ['Public Internet', 'The network that connects people to your system.', 'A reader opens your site from their home Wi-Fi.'],
  ['DNS Lookup|DNS', 'The Domain Name System finds the IP address for a name.', 'You enter example.com. Your phone looks up its address before connecting.'],
  ['IP address|IP addresses', 'An address that tells a device where to send data.', 'Your phone can use 192.0.2.1 to reach a server on a test network.'],
  ['App Server|app servers|application server', 'Runs your code and decides how to answer a request.', 'It checks if you can see a private post before sending it.'],
  ['Database|databases|DB', 'Stores information so the app can find it later.', 'Your posts are still there after you restart the app.'],
  ['SQL Database|SQL databases', 'A database you can query using a language called SQL.', 'Find all orders for one customer, newest first.'],
  ['SQL', 'A language for asking a database to find or change data.', 'SELECT title FROM posts asks for every post title.'],
  ['Read|reads', 'Looking up saved information.', 'Open a message without changing its contents.'],
  ['Write|writes', 'Saving a change to data.', 'Change your profile picture.'],
  ['Latency|response time', 'How long you wait for an answer.', 'A reply that arrives in 0.2 seconds took 200 milliseconds.'],
  ['p99|p99 latency|tail latency', 'A time that about 99 out of 100 requests finish within.', 'A p99 of 300 ms means about 1 in 100 requests takes longer.'],
  ['Uptime', 'How much of the time a service is available.', 'A site up for 59 minutes of an hour had one minute of downtime.'],
  ['Request success|success rate', 'The share of requests that get a successful answer.', 'If 98 of 100 requests succeed, the success rate is 98%.'],
  ['Traffic|QPS|req/s|requests per second', 'How many requests reach your system over time.', 'If 50 people each open two posts in one second, that can mean 100 requests per second.'],
  ['Load Balancer|load balancers|LB', 'Shares incoming requests across servers.', 'One server gets the first request and another gets the next.'],
  ['Stateless|stateless server', 'A server does not need to remember your last request to handle the next one.', 'Any server can load your cart from a shared database.'],
  ['Scale out|scale-out|horizontal scaling', 'Add more machines to share the work.', 'Run three app servers instead of one.'],
  ['Scale up|scale-up|vertical scaling', 'Give one machine more resources.', 'Increase a server from 4 GB of memory to 8 GB.'],
  ['Memory Cache|cache|caches', 'A fast place to keep copies of frequently used data.', 'Read a popular post from memory instead of asking the database every time.'],
  ['Cache hit|cache hits|hit rate|cache hit rate', 'A hit means the cache already has the answer.', 'If the cache serves 8 of 10 requests, the hit rate is 80%.'],
  ['TTL|time to live', 'How long a saved copy can be reused before it expires.', 'A price cached for 60 seconds might briefly show the old price.'],
  ['Edge CDN|CDN|content delivery network', 'A network that keeps copies of files close to users.', 'A viewer in Tokyo downloads a photo from a nearby server instead of one in London.'],
  ['Object Storage|blob storage', 'Stores files under unique names or keys.', 'Keep a video in storage and its title in the database.'],
  ['Read Replica|read replicas|replica|replicas', 'A copy of a database that can answer reads.', 'A copy serves product pages while the original saves orders.'],
  ['Replication lag', 'The delay before a copy catches up with the original.', 'Your new profile photo takes two seconds to appear on another device.'],
  ['Replication|asynchronous replication|synchronous replication', 'Keeping copies of data on other machines.', 'When you save a post, the database sends that change to a second machine.'],
  ['File Splitter|chunker|chunking', 'Divides a large file into smaller pieces.', 'If one piece fails to upload, retry just that piece.'],
  ['Message Queue|message queues|queue|queues', 'Holds jobs until something is ready to process them.', 'Videos wait here while all the encoders are busy.'],
  ['Video Encoder|video encoders|transcoder|transcoding', 'Converts video into a format or size a device can play.', 'Make a lower-resolution version for a slow connection.'],
  ['API', 'A set of rules for how programs ask each other for things.', 'A phone asks for post 42 using GET /posts/42.'],
  ['API Gateway|gateway|API Gateway & Firewall', 'A single entry point that checks and routes requests.', 'Send a photo upload to storage and a login to the account service.'],
  ['Firewall|WAF', 'Filters traffic using security rules.', 'Block requests from a source that is not allowed to connect.'],
  ['Rate limiting|rate limit|rate limiter', 'A rule that limits how often someone can make requests.', 'Allow five password reset requests per hour.'],
  ['Shard Router|shard routers|shard proxy|Vitess|Citus|ProxySQL', 'Hashes a partition key and forwards each query to the exact database shard that owns it.', 'Vitess checks user_id and routes the write straight to Shard 2 instead of scanning every shard.'],
  ['Sharded Database|sharding|database sharding|shards|shard', 'Splitting data across databases so each handles a smaller share.', 'Store some users on database A and the rest on database B.'],
  ['Partition key|shard key', 'The value used to decide where to store a record.', 'Use a customer ID to keep all their orders together.'],
  ['B-tree', 'Keeps keys sorted so the database can quickly find a value or a range.', 'Look up every booking between Monday and Friday.'],
  ['LSM-tree|LSM tree', 'Groups new writes together and merges saved files later.', 'Collect thousands of activity events without updating a sorted file for every event.'],
  ['Transaction|transactions', 'A group of changes that must succeed or fail together.', 'Take $5 from one account and add it to another, or do neither.'],
  ['Health Monitor|health check|health checks', 'Checks whether a service is still working.', 'Send a small test request every few seconds to spot a failed server.'],
  ['Failover', 'Switching to a backup when something stops working.', 'A second database takes over after the first crashes.'],
  ['Single point of failure|SPOF', 'One part that can stop the whole system if it fails.', 'With only one app server, a crash takes the site offline.'],
  ['Metadata', 'Information about a file rather than the file itself.', 'A video title and duration are metadata. The video itself is not.'],
  ['Feed Worker|feed workers|fan-out|fanout', 'A feed worker can send one update to many feeds. That spreading is called fan-out.', 'A new post appears in the feeds of 500 followers.'],
  ['Hot key|hot partition', 'One record or group of records gets far more traffic than the rest.', 'A viral post gets a million views while other posts get ten.'],
  ['WebSocket|WebSockets|Live WebSocket Server|WebSocket Server', 'An open connection that lets either side send a message at any time.', 'A new chat message appears without refreshing the page.'],
  ['Idempotency key|idempotency|idempotent', 'An idempotency key identifies a repeated operation so it only takes effect once.', 'Retry a payment with the same key without charging the card twice.'],
  ['Circuit breaker', 'Temporarily stops sending requests to a failing service.', 'Skip recommendations while that service recovers so the video still plays.'],
  ['SLO|service level objective', 'A measurable target for how well a service should work.', 'Aim for 99.9% of requests to succeed each month.'],
  ['Daily active users|daily users|DAU', 'How many different people use the app in one day.', 'One person opening the app ten times still counts as one daily user.'],
  ['Concurrency|concurrent users', 'How many things are happening at the same time.', 'A site can have a million daily visitors but only 500 online right now.'],
];

export const glossary = new Map<string, Definition>();
for (const [names, meaning, example] of entries) {
  const aliases = names.split('|');
  const entry = { name: aliases[0], meaning, example };
  for (const alias of aliases) glossary.set(alias.toLowerCase(), entry);
}

const aliases = [...glossary.keys()].sort((first, second) => second.length - first.length)
  .map(alias => alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
export const termPattern = new RegExp(`\\b(${aliases.join('|')})\\b`, 'gi');
