import logging
import json
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text
from typing import Optional

from app.db.session import get_db

logger = logging.getLogger(__name__)
router = APIRouter()

@router.get("")
async def get_regional_methanol_metrics(
    periodBlock: int = Query(1),
    region: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db)
):
    try:
        # Map frontend period blocks back to their exact sheet tab years
        # 1 -> 2026, 2 -> 2025, 3 -> 2024, 4 -> 2023, 5 -> 2022, 6 -> 2021, 7 -> 2020
        target_year = 2027 - periodBlock
        
        sql_params = {"target_year": target_year}
        sql_filters = "WHERE mrl.reporting_year = :target_year"

        if region and region != "All":
            sql_params["region_name"] = region
            sql_filters += " AND mrl.region_name = :region_name"

        query_text = f"""
            SELECT 
                mrl.product_name AS product,
                mrl.region_name AS region,
                mrl.producer_name AS producer,
                json_build_object(
                  'Jan', COALESCE(mrl.jan, 0.0),
                  'Feb', COALESCE(mrl.feb, 0.0),
                  'Mar', COALESCE(mrl.mar, 0.0),
                  'Apr', COALESCE(mrl.apr, 0.0),
                  'May', COALESCE(mrl.may, 0.0),
                  'Jun', COALESCE(mrl.jun, 0.0),
                  'Jul', COALESCE(mrl.jul, 0.0),
                  'Aug', COALESCE(mrl.aug, 0.0),
                  'Sep', COALESCE(mrl.sep, 0.0),
                  'Oct', COALESCE(mrl.oct, 0.0),
                  'Nov', COALESCE(mrl.nov, 0.0),
                  'Dec', COALESCE(mrl.dec, 0.0),
                  'Total', COALESCE(mrl.total_reported, 0.0)
                ) AS months_payload
            FROM public.methanol_production_ledger mrl
            {sql_filters}
            ORDER BY mrl.region_name ASC;
        """

        result = await db.execute(text(query_text), sql_params)
        
        rows = []
        for mapping in result.mappings():
            months_data = mapping["months_payload"]
            
            if isinstance(months_data, str):
                try:
                    months_data = json.loads(months_data)
                except Exception:
                    pass

            rows.append({
                "product": str(mapping["product"]),
                "region": str(mapping["region"]),
                "producer": str(mapping["producer"]),
                "periodBlock": periodBlock,
                "months": months_data
            })

        return {"success": True, "data": rows}

    except Exception as e:
        logger.error(f"🚨 Regional Methanol API Compilation Failure: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Database Crash: {str(e)}")
