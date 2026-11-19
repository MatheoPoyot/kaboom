// PM2, lancé par ton utilisateur du VPS, sans sudo (voir deploy/README.md).
//   pm2 start deploy/ecosystem.config.cjs && pm2 save
module.exports = {
  apps: [
    {
      name: 'kaboom',
      cwd: '/var/www/kaboom',
      script: 'src/server/index.ts',
      // Node lit .env lui-même (DATABASE_URL, SMTP_URL…) : pas de dépendance dotenv.
      node_args: '--env-file=.env',
      env: { NODE_ENV: 'production', HOST: '127.0.0.1', PORT: '3100' },
      // 1 Go de RAM pour tout le serveur : au-delà de 250 Mo, quelque chose fuit, on redémarre.
      max_memory_restart: '250M',
      // Le serveur sauvegarde les parties en cours avant de s'arrêter (SIGINT) : on lui en laisse le temps.
      kill_timeout: 8000,
    },
  ],
}
