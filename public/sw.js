self.addEventListener('push', (e) => {
  const d = e.data ? e.data.json() : { title: 'Śistu', body: '' };
  e.waitUntil(
    self.registration.showNotification(d.title, {
      body: d.body,
      icon: '/icon-192.png',
      tag: 'sistu',
    })
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    clients.matchAll({ type: 'window' }).then((list) =>
      list.length ? list[0].focus() : clients.openWindow('/')
    )
  );
});