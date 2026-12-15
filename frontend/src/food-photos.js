// 음식점·메뉴 대표 이미지. 업로드 이미지가 있으면 항상 우선한다.
// 시드 데이터에 이미지가 없는 경우에만 번들 사진(public/food) 또는 자체 제작 일러스트(public/illustrations)를 쓴다.
export const foodPhotos = {
  hero: '/food/tteokbokki.webp',
  pork: '/food/jeyuk-deopbap.webp',
  chicken: '/food/korean-fried-chicken.webp',
};

export const illustrations = {
  mandu: '/illustrations/mandu.svg',
  yangnyeom: '/illustrations/yangnyeom-chicken.svg',
  fries: '/illustrations/fries.svg',
  cola: '/illustrations/cola.svg',
  bowl: '/illustrations/bowl.svg',
};

const seedRestaurantPhotos = {
  301: foodPhotos.pork,
  302: foodPhotos.chicken,
};

const seedMenuPhotos = {
  401: foodPhotos.pork,
  402: illustrations.mandu,
  403: foodPhotos.chicken,
  404: illustrations.yangnyeom,
  405: illustrations.fries,
  406: illustrations.cola,
};

export function restaurantPhoto(restaurant) {
  return restaurant.image_path || seedRestaurantPhotos[restaurant.restaurant_id];
}

export function menuPhoto(menu) {
  return menu.image_path || seedMenuPhotos[menu.menu_id];
}
