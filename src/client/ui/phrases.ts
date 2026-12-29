/** The little line under the title, a different one each time the menu is shown. */
const PHRASES = [
  'A railway on the kitchen table', 'Choo choo!', 'Now with more cardboard', 'Mind the gap!', 'All aboard!', 'Tickets, please', 'Folded with care', 'No scissors were run with',
  'Some assembly required', 'Contains small parts', 'Recycle me', 'Glue not included', 'This side up', 'Keep dry', 'Paper cuts sold separately', 'Hand-torn and proud of it',
  'May the forks be with you', 'One does not simply lay track', 'Winter is not coming. No snow yet', 'I’ll be back, after this loop', 'To infinity and Cindermoor', 'Here’s looking at choo',
  'You shall not pass this signal', 'Houston, we have a junction', 'Keep your friends close and your coal closer', 'There’s no place like the depot', 'I’m on a train!', 'The cake is in the mail van',
  'It’s dangerous to go alone. Take a wagon', 'Gotta deliver ’em all', 'Praise the sun, and the headlight', 'Would you like to know more track?', 'Live long and freight', 'Why so sidings?',
  'Snakes on a plain', 'My precious passengers', 'Roads? Where we’re going we need rails', 'Do a barrel wagon', 'Hello there', 'This is the way, one way', 'Wubba lubba chug chug', 'Keep calm and add a chain signal',
  'Ctrl yourself', 'Have you tried a loop?', 'Trains don’t reverse. Don’t ask', 'The train of thought has departed', 'On time, for once', 'Delayed by leaves on the line', 'A sheep approves',
  'Better than the real timetable', 'Built by someone, played by you', 'Tea break at Teapot Junction', 'Somebody left the lamp on', 'Please don’t feed the trains', 'Full steam ahead', 'Now in three dimensions',
  'Also try laying it diagonally', 'Cardboard: nature’s steel', 'Schedules are a state of mind', 'Ooh, a shiny coin',
];
let last = -1;
export function phrase(): string {
  let i = Math.floor(Math.random() * (PHRASES.length - 1));
  if (i >= last && last >= 0) i++;
  return PHRASES[(last = i)];
}
