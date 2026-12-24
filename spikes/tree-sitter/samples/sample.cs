using System;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace Shop.Orders;

public interface IOrderRepository { Task<Order?> FindAsync(Guid id); }

public record Money(decimal Amount, string Currency);

public abstract class Entity<TId> { public TId Id { get; init; } = default!; }

public class Order : Entity<Guid>, IDisposable
{
    private readonly List<string> _lines = new();
    public Order(IOrderRepository repo) { _repo = repo; }
    private readonly IOrderRepository _repo;

    public async Task<Money> TotalAsync(Guid id)
    {
        var order = await _repo.FindAsync(id);
        if (order is null) throw new InvalidOperationException("missing");
        decimal sum = 0;
        foreach (var l in _lines) { if (l.Length > 3) sum += 1; else sum += 2; }
        try { Log(sum); } catch (Exception) { return new Money(0, "USD"); }
        return new Money(sum, "USD");
    }

    private void Log(decimal v) => Console.WriteLine(v);
    public void Dispose() { }
}
