import { surveyPlanningApi } from "../api/surveyPlanning";
import { operationsApi } from "../api/operations";
import { resultsApi } from "../api/results";
import { mediaApi } from "../api/media";
import type { PermissionCode } from "../lib/authz";
import { queryClient } from "../lib/queryClient";
import { queryKeys, STALE_TIME } from "../lib/queryKeys";

export const mapVisualizationService = {
 site: async (id: string) => {
  return queryClient.fetchQuery({
   queryKey: queryKeys.sites.map(id),
   staleTime: STALE_TIME.STATIC,
   queryFn: async () => {
    const detail = await queryClient.fetchQuery({
     queryKey: queryKeys.sites.detail(id),
     staleTime: STALE_TIME.STATIC,
     queryFn: () => surveyPlanningApi.getSite(id, { include: "boundaries,plots" }),
    });
    const site = detail.site;
    const boundaries = site.boundaries ?? (await queryClient.fetchQuery({
     queryKey: queryKeys.sites.boundaries(id),
     staleTime: STALE_TIME.STATIC,
     queryFn: () => surveyPlanningApi.listBoundaries(id),
    })) ?? [];
    const plots = site.plots ?? (await queryClient.fetchQuery({
     queryKey: queryKeys.sites.plots(id),
     staleTime: STALE_TIME.STATIC,
     queryFn: () => surveyPlanningApi.listPlots(id),
    })) ?? [];
    return {
     site: site.center_point ? { type: "Feature", geometry: site.center_point, properties: { name: site.site_name, site_id: site.site_id } } : null,
     boundaries: boundaries.map((boundary) => ({ type: "Feature", geometry: boundary.boundary_geom, properties: { name: boundary.boundary_name, boundary_id: boundary.boundary_id, boundary_type: boundary.boundary_type } })),
     plots: plots.map((plot) => ({ type: "Feature", geometry: plot.plot_geom, properties: { name: plot.plot_name ?? plot.plot_code, plot_id: plot.plot_id, plot_code: plot.plot_code } })),
    } satisfies Record<string, unknown>;
   },
  });
 },
 mission:async(id:string,permissions:readonly PermissionCode[])=>{
  const detail=await operationsApi.getMission(id);
  const[boundaries,plots,flights,trees]=await Promise.all([
   permissions.includes("sites.read")?surveyPlanningApi.listBoundaries(detail.mission.site_id):Promise.resolve([]),
   permissions.includes("sites.read")?surveyPlanningApi.listPlots(detail.mission.site_id):Promise.resolve([]),
   permissions.includes("flights.read")?operationsApi.listFlights(id,{per_page:100}):Promise.resolve([]),
   permissions.includes("results.read")?resultsApi.getTreeGeoJson(id):Promise.resolve({type:"FeatureCollection" as const,features:[]}),
  ]);
  const media=permissions.includes("media.read")
   ?(await Promise.all(flights.map((flight)=>mediaApi.listMedia(flight.flight_session_id,{per_page:100})))).flat()
   :[];
    const flightDetails=permissions.includes("flights.read")
     ?await Promise.all(flights.map((flight)=>operationsApi.getFlight(flight.flight_session_id)))
     :[];
  return {
   site:{
    boundaries:boundaries.map((boundary)=>({type:"Feature",geometry:boundary.boundary_geom,properties:{name:boundary.boundary_name}})),
    plots:plots.map((plot)=>({type:"Feature",geometry:plot.plot_geom,properties:{name:plot.plot_name??plot.plot_code}})),
    trees:trees.features,
   },
    flights:flights.map((flight,index)=>{const waypoints=flightDetails[index]?.waypoints??[];return {...flight,route:waypoints.length>1?{type:"Feature",geometry:{type:"LineString",coordinates:waypoints.map((waypoint)=>waypoint.location.coordinates)},properties:{flight_code:flight.flight_code}}:null,waypoints:waypoints.map((waypoint)=>({type:"Feature",geometry:waypoint.location,properties:{flight_code:flight.flight_code,sequence_no:waypoint.sequence_no}}))};}),coverage:[],recapture_areas:[],
   media:media.filter((item)=>item.capture_location).map((item)=>({type:"Feature",geometry:item.capture_location,properties:{media_asset_id:item.media_asset_id,file_name:item.file_name}})),
  };
 },
 flight:async(id:string)=>{const[detail,media]=await Promise.all([operationsApi.getFlight(id),mediaApi.listMedia(id,{per_page:100})]);return{waypoints:[],captures:media.filter((item)=>item.capture_location).map((item)=>({type:"Feature",geometry:item.capture_location,properties:{media_asset_id:item.media_asset_id,file_name:item.file_name}})),takeoff:detail.flight.takeoff_location,landing:detail.flight.landing_location,plots:[],recapture_areas:[]};},
 results:(id:string)=>resultsApi.getTreeGeoJson(id),
};
