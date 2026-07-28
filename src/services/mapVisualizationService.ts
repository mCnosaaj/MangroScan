import{supabase}from"./supabaseClient";
async function rpc<T>(name:string,args:Record<string,unknown>):Promise<T>{const{data,error}=await supabase.rpc(name,args);if(error)throw error;return data as T;}
export const mapVisualizationService={
 site:(id:string)=>rpc<Record<string,unknown>>("get_survey_site_map",{p_site:id}),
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
