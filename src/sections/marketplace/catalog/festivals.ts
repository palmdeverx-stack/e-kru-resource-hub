const festivals = [
  {
    id: 'children',
    month: 1,
    th: 'วันเด็ก',
    en: 'Children’s Day',
    extra: ["Children's Day", 'Childrens Day'],
  },
  {
    id: 'teachers',
    month: 1,
    th: 'วันครู',
    en: 'Teachers’ Day',
    extra: ["Teacher's Day", "Teachers' Day"],
  },
  {
    id: 'chinese-new-year',
    month: 2,
    th: 'ตรุษจีน',
    en: 'Chinese New Year',
    extra: ['Lunar New Year'],
  },
  { id: 'valentine', month: 2, th: 'วาเลนไทน์', en: 'Valentine' },
  { id: 'songkran', month: 4, th: 'สงกรานต์', en: 'Songkran' },
  { id: 'school', month: 5, th: 'เปิดเทอม', en: 'Back to School', extra: ['เปิดภาคเรียน'] },
  { id: 'wai-khru', month: 6, th: 'ไหว้ครู', en: 'Wai Khru', extra: ['Wai Kru'] },
  { id: 'thai-language', month: 7, th: 'วันภาษาไทย', en: 'Thai Language Day' },
  { id: 'mothers', month: 8, th: 'วันแม่', en: 'Mother’s Day', extra: ["Mother's Day"] },
  {
    id: 'science',
    month: 8,
    th: 'วันวิทยาศาสตร์',
    en: 'Science Day',
    extra: ['สัปดาห์วิทยาศาสตร์'],
  },
  { id: 'halloween', month: 10, th: 'ฮาโลวีน', en: 'Halloween', extra: ['ฮัลโลวีน'] },
  { id: 'loy-krathong', month: 11, th: 'ลอยกระทง', en: 'Loy Krathong', extra: ['Loi Krathong'] },
  { id: 'fathers', month: 12, th: 'วันพ่อ', en: 'Father’s Day', extra: ["Father's Day"] },
  { id: 'christmas', month: 12, th: 'คริสต์มาส', en: 'Christmas', extra: ['คริสมาส'] },
  { id: 'new-year', month: 12, th: 'ปีใหม่', en: 'New Year' },
];

export function festivalsByMonth(month: number) {
  const distance = (value: number) => (value - month + 12) % 12;
  return [...festivals].sort((a, b) => distance(a.month) - distance(b.month));
}

export function findFestival(id: string | null) {
  if (id === 'all') return { id, th: 'ทุกเทศกาล', en: 'All occasions', extra: [] };
  return festivals.find((item) => item.id === id);
}

// Only curated terms enter the PostgREST expression, never URL input.
export function festivalFilter(id: string) {
  const selected = id === 'all' ? festivals : festivals.filter((item) => item.id === id);
  if (!selected.length) return null;
  const pattern = selected.flatMap((item) => [item.th, item.en, ...(item.extra ?? [])]).join('|');
  return ['title', 'title_en', 'short_description', 'short_description_en']
    .map((column) => `${column}.imatch."${pattern}"`)
    .join(',');
}
