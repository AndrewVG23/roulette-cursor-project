import { onRequest as __sheepshead_r___roomId___js_onRequest } from "/Users/andrewvangilder/Desktop/GitHub/roulette-cursor-project/functions/sheepshead/r/[[roomId]].js"
import { onRequest as __sheepshead_ws___roomId___js_onRequest } from "/Users/andrewvangilder/Desktop/GitHub/roulette-cursor-project/functions/sheepshead/ws/[[roomId]].js"
import { onRequest as __sheepshead_rooms_js_onRequest } from "/Users/andrewvangilder/Desktop/GitHub/roulette-cursor-project/functions/sheepshead/rooms.js"
import { onRequest as __api___path___js_onRequest } from "/Users/andrewvangilder/Desktop/GitHub/roulette-cursor-project/functions/api/[[path]].js"

export const routes = [
    {
      routePath: "/sheepshead/r/:roomId*",
      mountPath: "/sheepshead/r",
      method: "",
      middlewares: [],
      modules: [__sheepshead_r___roomId___js_onRequest],
    },
  {
      routePath: "/sheepshead/ws/:roomId*",
      mountPath: "/sheepshead/ws",
      method: "",
      middlewares: [],
      modules: [__sheepshead_ws___roomId___js_onRequest],
    },
  {
      routePath: "/sheepshead/rooms",
      mountPath: "/sheepshead",
      method: "",
      middlewares: [],
      modules: [__sheepshead_rooms_js_onRequest],
    },
  {
      routePath: "/api/:path*",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api___path___js_onRequest],
    },
  ]