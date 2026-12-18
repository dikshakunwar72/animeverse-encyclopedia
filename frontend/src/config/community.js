// Review sort options, shared by the anime page and the reviews page.
export const REVIEW_SORTS = [
  ['helpful', 'Most helpful'], ['newest', 'Newest'], ['oldest', 'Oldest'], ['highest', 'Highest rated'], ['lowest', 'Lowest rated'],
]

// Words shown next to each 1–10 score.
export const SCORE_LABELS = {
  1: 'Appalling', 2: 'Horrible', 3: 'Very bad', 4: 'Bad', 5: 'Average',
  6: 'Fine', 7: 'Good', 8: 'Very good', 9: 'Great', 10: 'Masterpiece',
}

// Reasons a reader can give when reporting a review (must match ReviewReport.Reason).
export const REPORT_REASONS = [
  ['spoilers', 'Unmarked spoilers'],
  ['spam', 'Spam or advertising'],
  ['offensive', 'Hateful or offensive'],
  ['harassment', 'Harassment or personal attack'],
  ['off_topic', 'Not about this anime'],
  ['other', 'Something else'],
]
