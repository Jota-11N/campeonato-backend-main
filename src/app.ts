import express from "express";
import cors from "cors";
import morgan from "morgan";
import dotenv from "dotenv";
import authRoutes from "./routes/auth.routes";
import tournamentsRoutes from "./routes/tournaments.routes";
import teamsRoutes from "./routes/teams.routes";
import playersRoutes from "./routes/players.routes";
import matchesRoutes from "./routes/matches.routes";
import userRoutes from "./routes/users.routes";
import teamCategoriesRoutes from "./routes/team-categories.routes";
import newsRoutes from "./routes/news.routes";
import standingsRoutes from './routes/standings.routes';
import healthRoutes from './routes/health.routes';

dotenv.config();

export const app = express();

// Configuración de CORS mejorada para desarrollo
const allowedOrigins = [
  "https://localhost:3000",
  "http://localhost:3000",
  "http://localhost:5173",
  "https://localhost:5173"
];

// Agregar URLs de las variables de entorno
if (process.env.CLIENT_URL) {
  allowedOrigins.push(...process.env.CLIENT_URL.split(','));
}
if (process.env.FRONTEND_URL) {
  allowedOrigins.push(process.env.FRONTEND_URL);
}
if (process.env.CORS_ORIGIN) {
  allowedOrigins.push(...process.env.CORS_ORIGIN.split(','));
}

// Eliminar duplicados
const uniqueOrigins = [...new Set(allowedOrigins.filter(Boolean))];

console.log('🌐 Orígenes CORS permitidos:', uniqueOrigins);

app.use(cors({ 
  origin: (origin, callback) => {
    // Permitir solicitudes sin origen (mobile apps, curl, etc.)
    if (!origin) {
      return callback(null, true);
    }
    
    // En desarrollo, permitir todo
    if (process.env.NODE_ENV === 'development') {
      console.log('✅ Desarrollo: Permitido origen:', origin);
      return callback(null, true);
    }
    
    // Verificar origen en producción
    if (uniqueOrigins.includes(origin)) {
      callback(null, true);
    } else {
      console.warn('🚫 Origen bloqueado por CORS:', origin);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type', 
    'Authorization', 
    'X-Requested-With', 
    'Accept',
    'Origin',
    'X-Auth-Token'
  ],
  exposedHeaders: ['Authorization'],
  optionsSuccessStatus: 200
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(morgan("dev"));

// Health check mejorado
app.get("/health", (_, res) => res.json({ 
  status: "ok", 
  timestamp: new Date().toISOString(),
  service: "campeonato-backend",
  environment: process.env.NODE_ENV,
  cors_origins: uniqueOrigins
}));

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/tournaments", tournamentsRoutes);
app.use("/api/teams", teamsRoutes);
app.use("/api/players", playersRoutes);
app.use("/api/matches", matchesRoutes); 
app.use("/api/users", userRoutes);
app.use("/api/team-categories", teamCategoriesRoutes);
app.use('/api/standings', standingsRoutes);
app.use("/api", newsRoutes);
app.use('/api', healthRoutes);

// Ruta para verificar CORS
app.options("*", cors());

// 404 handler
app.use("*", (req, res) => {
  res.status(404).json({
    success: false,
    message: `Ruta ${req.originalUrl} no encontrada`,
    method: req.method
  });
});

// Error handler global
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('❌ Error global:', {
    message: err.message,
    stack: err.stack,
    url: req.originalUrl,
    method: req.method
  });
  
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Error interno del servidor',
    ...(process.env.NODE_ENV === 'development' && { 
      stack: err.stack,
      path: req.path 
    })
  });
});

export default app;