const specialDays = {
  '1/1': ['新年好', '新年快乐！', '新的一年，先点亮一颗星。', 'star'],
  '10/1': ['节日好', '国庆快乐！', '今天的桌上也挂上了星星。', 'star'],
  '10/31': ['你好', '万圣节快乐！', '今晚的小电脑也有一颗糖。', 'pumpkin'],
  '12/24': ['你好', '平安夜好！', '我悄悄把星星挂在了桌上。', 'star'],
  '12/25': ['圣诞快乐', '圣诞快乐！', '我戴了新帽子，你发现了吗？', 'santa'],
};
const lunarDays = {
  '1/1': ['新春好', '新春快乐！', '给你拜年啦，祝你万事顺意。', 'lantern'],
  '1/15': ['节日好', '元宵快乐！', '小灯笼亮了，记得吃汤圆。', 'lantern'],
  '8/15': ['中秋好', '中秋快乐！', '今晚的月亮，落在我头顶了。', 'moon'],
};

function lunarKey(date) {
  try {
    const formatter = new Intl.DateTimeFormat('en-u-ca-chinese', { month: 'numeric', day: 'numeric' });
    if (formatter.resolvedOptions().calendar === 'chinese') return formatter.format(date);
  } catch {
    /* Some browsers ship only the Gregorian calendar. */
  }
  return '';
}

export function visitMoment(date) {
  const hour = date.getHours();
  const sleepy = hour >= 23 || hour < 5;
  const period = sleepy
    ? ['夜深了', '还没睡呀？', '我把屏幕调暗了一点。记得歇歇眼睛。']
    : hour < 11
      ? ['早上好', '早上好！', '刚开机，陪你逛逛 Ethan 的桌面。']
      : hour < 14
        ? ['中午好', '午安！', '午间休息，读点短的？']
        : hour < 18
          ? ['下午好', '下午好！', '要不要一起翻篇开发笔记？']
          : ['晚上好', '晚上好！', '坐一会儿吧，我给你留了一盏灯。'];
  const holiday = specialDays[date.getMonth() + 1 + '/' + date.getDate()] || lunarDays[lunarKey(date)];
  const [salute, title, body, decoration] = holiday || period;
  return { salute, title, body, decoration: decoration || '', sleepy };
}

export function nextNote(size, current, random = Math.random()) {
  if (size < 1) return -1;
  if (current < 0 || size === 1) return Math.floor(random * size);
  return (current + 1 + Math.floor(random * (size - 1))) % size;
}
