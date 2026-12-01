export const PORTRAIT_FORMS = ['blackgrowmon', 'youkomon', 'doumon', 'blackgalgomon'];
export const asset = (id: string) =>
  `${import.meta.env.BASE_URL}${PORTRAIT_FORMS.includes(id) ? 'portraits/' + id + '.jpg' : 'sprites/' + id + '.png'}`;
