export function registerNotificationRoutes(app, deps) {
  const { authRequired, readStore, writeStore } = deps;

  app.get('/api/notifications', authRequired, (req, res) => {
    const store = readStore();
    const notifications = store.notifications
      .filter((item) => item.userId === req.user.id)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 40);
    const unreadCount = notifications.filter((item) => !item.isRead).length;
    return res.json({ notifications, unreadCount });
  });

  app.patch('/api/notifications/:id/read', authRequired, (req, res) => {
    const store = readStore();
    const notification = store.notifications.find((item) => item.id === req.params.id && item.userId === req.user.id);
    if (!notification) return res.status(404).json({ message: 'Notification not found' });
    notification.isRead = true;
    notification.readAt = new Date().toISOString();
    writeStore(store);
    return res.json({ notification, message: 'Notification marked as read' });
  });

  app.patch('/api/notifications/read-all', authRequired, (req, res) => {
    const store = readStore();
    let changed = 0;
    for (const notification of store.notifications) {
      if (notification.userId === req.user.id && !notification.isRead) {
        notification.isRead = true;
        notification.readAt = new Date().toISOString();
        changed += 1;
      }
    }
    writeStore(store);
    return res.json({ message: 'All notifications marked as read', updated: changed });
  });
}
