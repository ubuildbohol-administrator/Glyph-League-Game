// Compact in drawing order. A busy frame can retire hundreds of particles,
// so reuse the array instead of allocating another list of all the survivors.
export function expire(items, lifetime) {
  let count = 0;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.age < (lifetime ?? item.life)) {
      if (i !== count) items[count] = item;
      count++;
    }
  }
  if (count !== items.length) items.length = count;
}
