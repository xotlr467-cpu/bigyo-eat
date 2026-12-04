export const foodPhotos = {
  hero: '/food/tteokbokki.webp',
  pork: '/food/jeyuk-deopbap.webp',
  chicken: '/food/korean-fried-chicken.webp',
};

const seedRestaurantPhotos = {
  301: foodPhotos.pork,
  302: foodPhotos.chicken,
};

const seedMenuPhotos = {
  401: foodPhotos.pork,
  403: foodPhotos.chicken,
};

export function restaurantPhoto(restaurant) {
  return restaurant.image_path || seedRestaurantPhotos[restaurant.restaurant_id];
}

export function menuPhoto(menu) {
  return menu.image_path || seedMenuPhotos[menu.menu_id];
}
