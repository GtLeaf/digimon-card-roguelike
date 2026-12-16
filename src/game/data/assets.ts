// 角色立绘路径：缺少像素动画的形态使用官方静态立绘。
export const PORTRAIT_FORMS = ['blackgrowmon', 'youkomon', 'doumon', 'blackgalgomon'];
export const asset = (id: string) =>
  `${import.meta.env.BASE_URL}${PORTRAIT_FORMS.includes(id) ? 'portraits/' + id + '.jpg' : 'sprites/' + id + '.png'}`;
