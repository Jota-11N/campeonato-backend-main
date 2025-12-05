// controllers/standings.controller.ts - ACTUALIZADO PARA SISTEMA DUAL
import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { AuthRequest } from "../types/express";

interface TeamStats {
  team: any;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
}

interface TeamDetailedStats {
  team: any;
  totalMatches: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  recentMatches: any[];
}

// ==================== RUTAS PÚBLICAS ====================

// Calcular y obtener tabla de posiciones
export const getTournamentStandings = async (req: Request, res: Response) => {
  try {
    const { tournamentId } = req.params;
    const { categoryId, phaseId, groupId } = req.query;
    
    // ✅ CAMBIO: Usar AuthRequest para permisos de visualización
    const authReq = req as AuthRequest;

    console.log(`📊 Calculando posiciones para torneo ${tournamentId}`);

    // Verificar permisos del torneo primero
    const tournament = await prisma.tournament.findUnique({
      where: { id: parseInt(tournamentId) },
      select: { 
        id: true, 
        name: true, 
        userId: true, 
        isPublic: true 
      }
    });

    if (!tournament) {
      return res.status(404).json({ 
        success: false,
        error: "Torneo no encontrado" 
      });
    }

    // Verificar si el usuario puede ver el torneo
    const canViewTournament = tournament.isPublic || 
                             (authReq.user && (
                               authReq.user.role === 'ADMIN' || 
                               tournament.userId === authReq.user.id
                             ));

    if (!canViewTournament) {
      return res.status(403).json({ 
        success: false,
        error: "No tienes permisos para ver este torneo" 
      });
    }

    // Obtener categorías del torneo
    const categories = await prisma.category.findMany({
      where: {
        tournamentId: parseInt(tournamentId),
        ...(categoryId && { id: parseInt(categoryId as string) })
      },
      include: {
        tournament: {
          select: {
            id: true,
            name: true,
            userId: true,
            isPublic: true
          }
        },
        phases: {
          where: phaseId ? { id: parseInt(phaseId as string) } : {},
          include: {
            groups: {
              where: groupId ? { id: parseInt(groupId as string) } : {},
              include: {
                matches: {
                  where: {
                    // Solo mostrar partidos según permisos
                    tournament: {
                      OR: [
                        { isPublic: true },
                        authReq.user ? { userId: authReq.user.id } : { isPublic: false }
                      ]
                    }
                  },
                  include: {
                    homeTeam: true,
                    awayTeam: true
                  }
                }
              }
            },
            matches: {
              where: {
                // Solo mostrar partidos según permisos
                tournament: {
                  OR: [
                    { isPublic: true },
                    authReq.user ? { userId: authReq.user.id } : { isPublic: false }
                  ]
                }
              },
              include: {
                homeTeam: true,
                awayTeam: true
              }
            }
          }
        },
        teams: {
          include: {
            team: true
          }
        }
      }
    });

    if (!categories.length) {
      return res.status(200).json({ 
        success: true,
        data: [],
        message: "No se encontraron categorías para este torneo",
        tournament: {
          id: tournament.id,
          name: tournament.name,
          isPublic: tournament.isPublic
        }
      });
    }

    // Calcular posiciones para cada categoría
    const standings = await Promise.all(
      categories.map(async (category) => {
        const categoryStandings = {
          category: {
            id: category.id,
            name: category.name,
            sportType: category.sportType
          },
          phases: await Promise.all(
            category.phases.map(async (phase) => {
              // Si la fase tiene grupos, calcular por grupo
              if (phase.groups.length > 0) {
                const groupStandings = await Promise.all(
                  phase.groups.map(async (group) => ({
                    group: {
                      id: group.id,
                      name: group.name
                    },
                    standings: await calculateGroupStandings(group.matches, category.teams.map(t => t.team))
                  }))
                );
                
                return {
                  phase: {
                    id: phase.id,
                    name: phase.name,
                    phaseType: phase.phaseType
                  },
                  groupStandings
                };
              } else {
                // Si no tiene grupos, calcular directamente de la fase
                return {
                  phase: {
                    id: phase.id,
                    name: phase.name,
                    phaseType: phase.phaseType
                  },
                  standings: await calculateGroupStandings(phase.matches, category.teams.map(t => t.team))
                };
              }
            })
          )
        };

        return categoryStandings;
      })
    );

    res.json({
      success: true,
      data: standings,
      tournament: {
        id: tournament.id,
        name: tournament.name,
        isPublic: tournament.isPublic
      },
      viewerInfo: {
        isAuthenticated: !!authReq.user,
        isAdmin: authReq.user?.role === 'ADMIN',
        isTournamentOwner: tournament.userId === authReq.user?.id
      }
    });
  } catch (error) {
    console.error("❌ Error calculando posiciones:", error);
    res.status(500).json({ 
      success: false,
      error: "Error al calcular las posiciones" 
    });
  }
};

// Obtener estadísticas detalladas de un equipo
export const getTeamStats = async (req: Request, res: Response) => {
  try {
    const { tournamentId, teamId } = req.params;
    
    // ✅ CAMBIO: Usar AuthRequest para permisos de visualización
    const authReq = req as AuthRequest;

    // Verificar permisos del torneo
    const tournament = await prisma.tournament.findUnique({
      where: { id: parseInt(tournamentId) },
      select: { 
        id: true, 
        name: true, 
        userId: true, 
        isPublic: true 
      }
    });

    if (!tournament) {
      return res.status(404).json({ 
        success: false,
        error: "Torneo no encontrado" 
      });
    }

    // Verificar si el usuario puede ver el torneo
    const canViewTournament = tournament.isPublic || 
                             (authReq.user && (
                               authReq.user.role === 'ADMIN' || 
                               tournament.userId === authReq.user.id
                             ));

    if (!canViewTournament) {
      return res.status(403).json({ 
        success: false,
        error: "No tienes permisos para ver este torneo" 
      });
    }

    const team = await prisma.team.findUnique({ 
      where: { id: parseInt(teamId) } 
    });

    if (!team) {
      return res.status(404).json({ 
        success: false,
        error: "Equipo no encontrado" 
      });
    }

    // Verificar que el equipo está en el torneo
    const teamInTournament = await prisma.teamCategory.findFirst({
      where: {
        teamId: parseInt(teamId),
        category: {
          tournamentId: parseInt(tournamentId)
        }
      }
    });

    if (!teamInTournament) {
      return res.status(400).json({ 
        success: false,
        error: "El equipo no está inscrito en este torneo" 
      });
    }

    const matches = await prisma.match.findMany({
      where: {
        tournamentId: parseInt(tournamentId),
        OR: [
          { homeTeamId: parseInt(teamId) },
          { awayTeamId: parseInt(teamId) }
        ],
        status: 'PLAYED'
      },
      include: {
        homeTeam: {
          select: {
            id: true,
            name: true,
            shortName: true,
            logo: true
          }
        },
        awayTeam: {
          select: {
            id: true,
            name: true,
            shortName: true,
            logo: true
          }
        },
        phase: {
          select: {
            id: true,
            name: true,
            phaseType: true
          }
        },
        group: {
          select: {
            id: true,
            name: true
          }
        }
      },
      orderBy: {
        date: 'desc'
      }
    });

    const stats: TeamDetailedStats = {
      team: {
        id: team.id,
        name: team.name,
        shortName: team.shortName,
        logo: team.logo,
        foundedYear: team.foundedYear,
        city: team.city
      },
      totalMatches: matches.length,
      wins: matches.filter(m => 
        m.homeScore !== null && m.awayScore !== null && (
          (m.homeTeamId === parseInt(teamId) && m.homeScore > m.awayScore) ||
          (m.awayTeamId === parseInt(teamId) && m.awayScore > m.homeScore)
        )
      ).length,
      draws: matches.filter(m => 
        m.homeScore !== null && m.awayScore !== null && m.homeScore === m.awayScore
      ).length,
      losses: matches.filter(m => 
        m.homeScore !== null && m.awayScore !== null && (
          (m.homeTeamId === parseInt(teamId) && m.homeScore < m.awayScore) ||
          (m.awayTeamId === parseInt(teamId) && m.awayScore < m.homeScore)
        )
      ).length,
      goalsFor: matches.reduce((total, m) => {
        if (m.homeScore === null || m.awayScore === null) return total;
        return total + (m.homeTeamId === parseInt(teamId) ? m.homeScore : m.awayScore);
      }, 0),
      goalsAgainst: matches.reduce((total, m) => {
        if (m.homeScore === null || m.awayScore === null) return total;
        return total + (m.homeTeamId === parseInt(teamId) ? m.awayScore : m.homeScore);
      }, 0),
      recentMatches: matches.slice(0, 5).map(match => ({
        id: match.id,
        date: match.date,
        venue: match.venue,
        status: match.status,
        homeTeam: match.homeTeam,
        awayTeam: match.awayTeam,
        homeScore: match.homeScore,
        awayScore: match.awayScore,
        phase: match.phase,
        group: match.group,
        isHomeTeam: match.homeTeamId === parseInt(teamId)
      })),
      goalDifference: 0,
      points: 0
    };

    stats.goalDifference = stats.goalsFor - stats.goalsAgainst;
    stats.points = (stats.wins * 3) + stats.draws;

    // Calcular porcentajes
    const winPercentage = stats.totalMatches > 0 ? (stats.wins / stats.totalMatches) * 100 : 0;
    const drawPercentage = stats.totalMatches > 0 ? (stats.draws / stats.totalMatches) * 100 : 0;
    const lossPercentage = stats.totalMatches > 0 ? (stats.losses / stats.totalMatches) * 100 : 0;

    res.json({
      success: true,
      data: {
        ...stats,
        percentages: {
          wins: Math.round(winPercentage * 10) / 10,
          draws: Math.round(drawPercentage * 10) / 10,
          losses: Math.round(lossPercentage * 10) / 10
        },
        averages: {
          goalsForPerMatch: stats.totalMatches > 0 ? Math.round((stats.goalsFor / stats.totalMatches) * 10) / 10 : 0,
          goalsAgainstPerMatch: stats.totalMatches > 0 ? Math.round((stats.goalsAgainst / stats.totalMatches) * 10) / 10 : 0,
          pointsPerMatch: stats.totalMatches > 0 ? Math.round((stats.points / stats.totalMatches) * 10) / 10 : 0
        }
      },
      tournament: {
        id: tournament.id,
        name: tournament.name,
        isPublic: tournament.isPublic
      },
      viewerInfo: {
        isAuthenticated: !!authReq.user,
        isAdmin: authReq.user?.role === 'ADMIN',
        isTournamentOwner: tournament.userId === authReq.user?.id
      }
    });
  } catch (error) {
    console.error("❌ Error obteniendo estadísticas del equipo:", error);
    res.status(500).json({ 
      success: false,
      error: "Error al obtener estadísticas" 
    });
  }
};

// ==================== FUNCIÓN HELPER ====================

// Función para calcular posiciones de un grupo
async function calculateGroupStandings(matches: any[], teams: any[]): Promise<TeamStats[]> {
  // Inicializar estadísticas para cada equipo
  const teamStats: { [key: number]: TeamStats } = {};

  teams.forEach(team => {
    teamStats[team.id] = {
      team: {
        id: team.id,
        name: team.name,
        shortName: team.shortName,
        logo: team.logo
      },
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDifference: 0,
      points: 0
    };
  });

  // Procesar partidos jugados
  matches.filter(match => match.status === 'PLAYED').forEach(match => {
    const homeStats = teamStats[match.homeTeamId];
    const awayStats = teamStats[match.awayTeamId];

    if (homeStats && awayStats && match.homeScore !== null && match.awayScore !== null) {
      // Incrementar partidos jugados
      homeStats.played++;
      awayStats.played++;

      // Actualizar goles
      homeStats.goalsFor += match.homeScore;
      homeStats.goalsAgainst += match.awayScore;
      awayStats.goalsFor += match.awayScore;
      awayStats.goalsAgainst += match.homeScore;

      // Calcular diferencia de goles
      homeStats.goalDifference = homeStats.goalsFor - homeStats.goalsAgainst;
      awayStats.goalDifference = awayStats.goalsFor - awayStats.goalsAgainst;

      // Determinar resultado y puntos
      if (match.homeScore > match.awayScore) {
        // Victoria local
        homeStats.wins++;
        homeStats.points += 3;
        awayStats.losses++;
      } else if (match.homeScore < match.awayScore) {
        // Victoria visitante
        awayStats.wins++;
        awayStats.points += 3;
        homeStats.losses++;
      } else {
        // Empate
        homeStats.draws++;
        awayStats.draws++;
        homeStats.points += 1;
        awayStats.points += 1;
      }
    }
  });

  // Convertir a array y ordenar
  const standingsArray = Object.values(teamStats);
  
  // Ordenar por: 1. Puntos, 2. Diferencia de goles, 3. Goles a favor
  standingsArray.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
    return b.goalsFor - a.goalsFor;
  });

  // Agregar posición
  return standingsArray.map((standing, index) => ({
    position: index + 1,
    ...standing
  }));
}

export default {
  getTournamentStandings,
  getTeamStats
};