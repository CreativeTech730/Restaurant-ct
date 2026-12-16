IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID('dbo.stock_transactions')
      AND name = 'UX_stock_transactions_order_usage'
)
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX
        UX_stock_transactions_order_usage
    ON dbo.stock_transactions (
        restaurant_id,
        branch_id,
        inventory_item_id,
        reference_id
    )
    WHERE transaction_type = 'USAGE'
      AND reference_type = 'ORDER'
      AND reference_id IS NOT NULL;
END;