import { surveyPlanningApi } from "../api/surveyPlanning";
import{supabase}from"./supabaseClient";
async function rpc<T>(name:string,args:Record<string,unknown>):Promise<T>{const{data,error}=await supabase.rpc(name,args);if(error)throw error;return data as T;}
export const mapVisualizationService={
 site:async(id:string)=>{
  const [{site},boundaries,plots]=await Promise.all([
   surveyPlanningApi.getSite(id),surveyPlanningApi.listBoundaries(id),surveyPlanningApi.listPlots(id),
  ]);
  return {
   site:site.center_point?{type:"Feature",geometry:site.center_point,properties:{name:site.site_name,site_id:site.site_id}}:null,
   boundaries:boundaries.map((boundary)=>({type:"Feature",geometry:boundary.boundary_geom,properties:{name:boundary.boundary_name,boundary_id:boundary.boundary_id,boundary_type:boundary.boundary_type}})),
   plots:plots.map((plot)=>({type:"Feature",geometry:plot.plot_geom,properties:{name:plot.plot_name??plot.plot_code,plot_id:plot.plot_id,plot_code:plot.plot_code}})),
  } satisfies Record<string,unknown>;
 },
 mission:async(id:string)=>{
  const [workspace,coverage]=await Promise.all([
   rpc<Record<string,unknown>>("get_mission_map",{p_mission:id}),
   rpc<{features:GeoJSON.Feature[]}>("get_mission_coverage_geojson",{p_mission_id:id}),
  ]);
  const coverageFeatures=coverage.features??[];
  return {
   ...workspace,
   coverage:coverageFeatures,
   recapture_areas:coverageFeatures.filter((item)=>["recapture","uncovered","excluded"].includes(String(item.properties?.coverage_type))),
  };
 },
 flight:(id:string)=>rpc<Record<string,unknown>>("get_flight_route_map",{p_flight:id}),
 results:(id:string)=>rpc<{type:"FeatureCollection";features:GeoJSON.Feature[]}>("get_mission_ai_results",{p_mission:id}),
};
