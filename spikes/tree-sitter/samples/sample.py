from dataclasses import dataclass
import abc


class Repo(abc.ABC):
    @abc.abstractmethod
    def find(self, id: str): ...


@dataclass
class Order:
    id: str
    lines: list[str]


class Service(Repo, object):
    def __init__(self, repo: Repo) -> None:
        self.repo = repo

    @property
    def name(self) -> str:
        return "svc"

    async def total(self, id: str) -> int:
        order = self.repo.find(id)
        n = 0
        for l in order.lines:
            if len(l) > 3:
                n += 2
            else:
                n += 1
        try:
            return n
        except ValueError:
            return 0


def helper(x):
    while x > 0:
        x -= 1
    return x
