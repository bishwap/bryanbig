// The actual invitation. Each stage reveals one piece.
export const INVITE = {
  buck: 'Bryan',
  // calendar entry (end is the day after, per the iCalendar all-day convention) and map search
  when: { start: '20270122', end: '20270125' },
  map: 'Bluebush Estate, Lovedale NSW',
  dates: {
    title: 'THE DATES',
    lines: ['Friday 22 – Sunday 24 January 2027', 'Friday afternoon to Sunday morning', 'Lock it in. No excuses.'],
  },
  bring: {
    title: 'WHAT TO BRING',
    lines: ['Clothes for Friday afternoon, all of Saturday and Sunday morning', 'Tennis gear', 'Swimming gear', 'Fancy lunch outfit', 'Outdoor gear', 'Closed shoes for a potential activity'],
  },
  location: {
    title: 'THE LOCATION',
    lines: ['Bluebush Estate', 'Lovedale'],
  },
  itinerary: {
    title: 'THE ITINERARY',
    lines: ['Dean will send the itinerary closer to the dates.', 'Until then: turn up, bring the gear, follow orders.'],
  },
};
