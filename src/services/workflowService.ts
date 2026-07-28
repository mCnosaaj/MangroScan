import { supabase } from "./supabaseClient";
export interface MissionWorkspace {mission:Record<string,unknown>;site:Record<string,unknown>;team:Record<string,unknown>[];resources:{drones:Record<string,unknown>[];sensors:Record<string,unknown>[];batteries:Record<string,unknown>[]};plots:Record<string,unknown>[];coverage:Record<string,unknown>[];flights:Record<string,unknown>[];processing_jobs:Record<string,unknown>[];result_counts:Record<string,number>}
export interface FlightWorkspace {flight:Record<string,unknown>;mission:Record<string,unknown>;site:Record<string,unknown>;pilot:Record<string,unknown>;checklists:Record<string,unknown>[];waypoints:Record<string,unknown>[];environment:Record<string,unknown>[];battery_usage:Record<string,unknown>[];media:Record<string,unknown>[];sensor_data:Record<string,unknown>[];processing_jobs:Record<string,unknown>[]}
async function rpc<T>(name:string,args:Record<string,unknown>):Promise<T>{const {data,error}=await supabase.rpc(name,args);if(error)throw error;return data as T;}
export const workflowService={
 mission:(id:string)=>rpc<MissionWorkspace>("get_mission_workspace",{p_mission:id}),
 flight:(id:string)=>rpc<FlightWorkspace>("get_flight_workspace",{p_flight:id}),
 tree:(id:string)=>rpc<Record<string,unknown>>("get_tree_result_detail",{p_tree:id}),
 pendingFlights:()=>rpc<Record<string,unknown>[]>("get_flights_pending_review",{}),
 submitFlight:(id:string)=>rpc<void>("submit_flight_for_review",{p_flight:id}),
 reviewFlight:(id:string,decision:string,notes:string)=>rpc<void>("review_flight",{p_flight:id,p_decision:decision,p_notes:notes}),
};
