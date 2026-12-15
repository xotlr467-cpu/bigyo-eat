// 음식점·메뉴 대표 이미지. 업로드 이미지(image_path)가 있으면 항상 우선한다.
// 시드 데이터에 이미지가 없는 경우에만 번들 사진(public/food) 또는 자체 제작 일러스트(public/illustrations)를 쓴다.
// 그것도 없으면 null → 화면에서 카테고리 일러스트(CategoryArt)로 대체한다.
export const foodPhotos = {
  hero: '/food/tteokbokki.webp',
  pork: '/food/jeyuk-deopbap.webp',
  chicken: '/food/korean-fried-chicken.webp',
};

// 시연용 확장 카탈로그 사진 (생성 이미지 3x3 아틀라스를 잘라 만든 412px 정사각 WebP)
export const demoPhotos = {
  bibimbap: '/food/demo/bibimbap.webp',
  jajangmyeon: '/food/demo/jajangmyeon.webp',
  salmonSushi: '/food/demo/salmon-sushi.webp',
  pepperoniPizza: '/food/demo/pepperoni-pizza.webp',
  cheeseburger: '/food/demo/cheeseburger.webp',
  chickenSalad: '/food/demo/chicken-salad.webp',
  pho: '/food/demo/pho.webp',
  strawberryCake: '/food/demo/strawberry-cake.webp',
  bossam: '/food/demo/bossam.webp',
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
  311: demoPhotos.bibimbap, // 한식
  312: demoPhotos.jajangmyeon, // 중식
  313: demoPhotos.salmonSushi, // 일식
  314: demoPhotos.pepperoniPizza, // 피자
  315: demoPhotos.cheeseburger, // 햄버거
  316: demoPhotos.chickenSalad, // 샐러드
  317: demoPhotos.pho, // 아시안
  318: demoPhotos.strawberryCake, // 카페·디저트
  319: demoPhotos.bossam, // 족발·보쌈
  320: foodPhotos.hero, // 분식 (떡볶이)
};

const seedMenuPhotos = {
  401: foodPhotos.pork,
  402: illustrations.mandu,
  403: foodPhotos.chicken,
  404: illustrations.yangnyeom,
  405: illustrations.fries,
  406: illustrations.cola,
  // 시연 음식점 311~320 대표 메뉴 (음식점 3NN → 메뉴 4NN1)
  4111: demoPhotos.bibimbap,
  4121: demoPhotos.jajangmyeon,
  4126: illustrations.mandu, // 군만두
  4131: demoPhotos.salmonSushi,
  4141: demoPhotos.pepperoniPizza,
  4146: illustrations.cola,
  4151: demoPhotos.cheeseburger,
  4154: illustrations.fries,
  4161: demoPhotos.chickenSalad,
  4171: demoPhotos.pho,
  4181: demoPhotos.strawberryCake,
  4191: demoPhotos.bossam,
  4201: foodPhotos.hero, // 떡볶이
};

export function restaurantPhoto(restaurant) {
  return restaurant.image_path || seedRestaurantPhotos[restaurant.restaurant_id] || null;
}

// 업로드 이미지 → 시드 사진/일러스트 → null(화면에서 카테고리 일러스트로 대체)
export function menuPhoto(menu) {
  return menu.image_path || seedMenuPhotos[menu.menu_id] || null;
}
