/** Tên 12 Unit sách Global Success lớp 6–9, để hiện các bài “Sắp có” */
export const GS_UNITS: Record<string, string[]> = {
  '6': ['My new school', 'My house', 'My friends', 'My neighbourhood', 'Natural wonders of Viet Nam', 'Our Tet holiday', 'Television', 'Sports and games', 'Cities of the world', 'Our houses in the future', 'Our greener world', 'Robots'],
  '7': ['Hobbies', 'Healthy living', 'Community service', 'Music and arts', 'Food and drink', 'A visit to a school', 'Traffic', 'Films', 'Festivals around the world', 'Energy sources', 'Travelling in the future', 'English-speaking countries'],
  '8': ['Leisure time', 'Life in the countryside', 'Teenagers', 'Ethnic groups of Viet Nam', 'Our customs and traditions', 'Lifestyles', 'Environmental protection', 'Shopping', 'Natural disasters', 'Communication in the future', 'Science and technology', 'Life on other planets'],
  '9': ['Local community', 'City life', 'Healthy living for teens', 'Remembering the past', 'Our experiences', 'Vietnamese lifestyle: then and now', 'Natural wonders of the world', 'Tourism', 'World Englishes', 'Planet Earth', 'Electronic devices', 'Career choices'],
};
export const unitNames = (curriculum: string, short: string) => (curriculum === 'Global Success' ? GS_UNITS[short] : undefined);
